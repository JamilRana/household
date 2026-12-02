"use server";

import { NO_GROUP } from "@/lib/scope";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getActiveGroupId } from "@/lib/actions/user";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DebtType, DebtStatus, TransactionType } from "@prisma/client";
import { encrypt } from "@/lib/encryption";

export interface SerializedDebtPayment {
  id: string;
  debtId: string;
  userId: string;
  amount: number;
  date: string;
  notes: string | null;
  createdAt: string;
}

export interface SerializedDebt {
  id: string;
  userId: string;
  groupId: string | null;
  type: DebtType; // LENT or BORROWED
  personName: string;
  amount: number;
  currency: string;
  dueDate: string | null;
  description: string | null;
  status: DebtStatus;
  createdAt: string;
  updatedAt: string;
  paidAmount: number;
  remainingAmount: number;
  isOverdue: boolean;
  payments: SerializedDebtPayment[];
}

export async function getDebts(): Promise<SerializedDebt[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const groupId = await getActiveGroupId(session.user.id);

  const debts = await prisma.debt.findMany({
    where: {
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    include: {
      payments: {
        orderBy: { date: "desc" },
      },
    },
    orderBy: [
      { status: "asc" }, // PENDING first, then PARTIALLY_PAID, then SETTLED
      { createdAt: "desc" },
    ],
  });

  const now = new Date();

  return debts.map((d) => {
    const totalPaid = d.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const originalAmount = Number(d.amount);
    const remaining = Math.max(0, originalAmount - totalPaid);
    const isOverdue = !!(d.dueDate && new Date(d.dueDate) < now && d.status !== DebtStatus.SETTLED);

    return {
      id: d.id,
      userId: d.userId,
      groupId: d.groupId,
      type: d.type,
      personName: d.personName,
      amount: originalAmount,
      currency: d.currency,
      dueDate: d.dueDate ? d.dueDate.toISOString().split("T")[0] : null,
      description: d.description,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
      paidAmount: totalPaid,
      remainingAmount: remaining,
      isOverdue,
      payments: d.payments.map((p) => ({
        id: p.id,
        debtId: p.debtId,
        userId: p.userId,
        amount: Number(p.amount),
        date: p.date.toISOString().split("T")[0],
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  });
}

const CreateDebtSchema = z.object({
  type: z.nativeEnum(DebtType),
  personName: z.string().min(1, "Person or institution name is required").max(100),
  amount: z.number().positive("Amount must be greater than zero"),
  dueDate: z.string().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  syncFinance: z.boolean().default(false),
});

export async function createDebt(values: z.infer<typeof CreateDebtSchema>) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const validated = CreateDebtSchema.parse(values);
  const groupId = await getActiveGroupId(session.user.id);

  const debt = await prisma.debt.create({
    data: {
      userId: session.user.id,
      groupId,
      type: validated.type,
      personName: validated.personName.trim(),
      amount: validated.amount,
      currency: "BDT",
      dueDate: validated.dueDate ? new Date(validated.dueDate) : null,
      description: validated.description?.trim() || null,
      status: DebtStatus.PENDING,
    },
  });

  // If user requested sync with Finance transactions:
  if (validated.syncFinance) {
    try {
      // Find suitable category
      const targetType = validated.type === DebtType.LENT ? TransactionType.EXPENSE : TransactionType.INCOME;
      let category = await prisma.category.findFirst({
        where: {
          type: targetType,
          OR: [{ userId: session.user.id }, { isSystem: true }],
          name: { contains: "Debt", mode: "insensitive" },
        },
      });

      if (!category) {
        category = await prisma.category.findFirst({
          where: {
            type: targetType,
            OR: [{ userId: session.user.id }, { isSystem: true }],
          },
        });
      }

      if (category) {
        const encryptedAmount = encrypt(validated.amount.toFixed(2), session.user.id);
        const desc = validated.type === DebtType.LENT
          ? `Loan given to ${validated.personName.trim()}`
          : `Borrowed from ${validated.personName.trim()}`;

        await prisma.transaction.create({
          data: {
            userId: session.user.id,
            groupId,
            type: targetType,
            amount: validated.amount,
            encryptedAmount,
            categoryId: category.id,
            date: new Date(),
            description: desc,
          },
        });
      }
    } catch (err) {
      console.error("Failed to sync finance transaction for debt creation:", err);
    }
  }

  revalidatePath("/finance");
  return {
    ...debt,
    amount: Number(debt.amount),
  };
}

const RecordPaymentSchema = z.object({
  debtId: z.string().min(1),
  amount: z.number().positive("Payment amount must be greater than zero"),
  date: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  syncFinance: z.boolean().default(false),
});

export async function recordDebtPayment(values: z.infer<typeof RecordPaymentSchema>) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const validated = RecordPaymentSchema.parse(values);
  const groupId = await getActiveGroupId(session.user.id);

  const debt = await prisma.debt.findFirst({
    where: {
      id: validated.debtId,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    include: { payments: true },
  });

  if (!debt) throw new Error("Loan/Debt record not found");

  const currentPaid = debt.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const newTotalPaid = currentPaid + validated.amount;
  const originalAmount = Number(debt.amount);

  const isFullSettle = newTotalPaid >= originalAmount - 0.01;
  const newStatus = isFullSettle ? DebtStatus.SETTLED : DebtStatus.PARTIALLY_PAID;

  await prisma.$transaction([
    prisma.debtPayment.create({
      data: {
        debtId: debt.id,
        userId: session.user.id,
        amount: validated.amount,
        date: validated.date ? new Date(validated.date) : new Date(),
        notes: validated.notes?.trim() || null,
      },
    }),
    prisma.debt.update({
      where: { id: debt.id },
      data: { status: newStatus },
    }),
  ]);

  // If user requested sync with Finance transactions:
  if (validated.syncFinance) {
    try {
      // Repaying borrowed money = Cash Outflow (EXPENSE)
      // Getting back lent money = Cash Inflow (INCOME)
      const targetType = debt.type === DebtType.BORROWED ? TransactionType.EXPENSE : TransactionType.INCOME;

      let category = await prisma.category.findFirst({
        where: {
          type: targetType,
          OR: [{ userId: session.user.id }, { isSystem: true }],
          name: { contains: "Debt", mode: "insensitive" },
        },
      });

      if (!category) {
        category = await prisma.category.findFirst({
          where: {
            type: targetType,
            OR: [{ userId: session.user.id }, { isSystem: true }],
          },
        });
      }

      if (category) {
        const encryptedAmount = encrypt(validated.amount.toFixed(2), session.user.id);
        const desc = debt.type === DebtType.BORROWED
          ? `Loan repayment to ${debt.personName}`
          : `Collected loan return from ${debt.personName}`;

        await prisma.transaction.create({
          data: {
            userId: session.user.id,
            groupId,
            type: targetType,
            amount: validated.amount,
            encryptedAmount,
            categoryId: category.id,
            date: validated.date ? new Date(validated.date) : new Date(),
            description: desc,
          },
        });
      }
    } catch (err) {
      console.error("Failed to sync finance transaction for debt payment:", err);
    }
  }

  revalidatePath("/finance");
  return { success: true };
}

export async function settleDebt(debtId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const groupId = await getActiveGroupId(session.user.id);

  const debt = await prisma.debt.findFirst({
    where: {
      id: debtId,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    include: { payments: true },
  });

  if (!debt) throw new Error("Debt not found");

  const currentPaid = debt.payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Math.max(0, Number(debt.amount) - currentPaid);

  if (remaining > 0) {
    await prisma.$transaction([
      prisma.debtPayment.create({
        data: {
          debtId: debt.id,
          userId: session.user.id,
          amount: remaining,
          date: new Date(),
          notes: "Settled in full",
        },
      }),
      prisma.debt.update({
        where: { id: debt.id },
        data: { status: DebtStatus.SETTLED },
      }),
    ]);
  } else {
    await prisma.debt.update({
      where: { id: debt.id },
      data: { status: DebtStatus.SETTLED },
    });
  }

  revalidatePath("/finance");
  return { success: true };
}

export async function deleteDebt(debtId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const groupId = await getActiveGroupId(session.user.id);

  const debt = await prisma.debt.findFirst({
    where: {
      id: debtId,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
  });

  if (!debt) throw new Error("Debt not found or permission denied");

  await prisma.debt.delete({
    where: { id: debtId },
  });

  revalidatePath("/finance");
  return { success: true };
}
