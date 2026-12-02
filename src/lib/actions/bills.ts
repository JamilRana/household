"use server";

import { NO_GROUP } from "@/lib/scope";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getActiveGroupId } from "@/lib/actions/user";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BillStatus, PaymentMethod, Recurrence, TransactionType } from "@prisma/client";
import { encrypt } from "@/lib/encryption";

export interface SerializedBill {
  id: string;
  userId: string;
  groupId: string | null;
  title: string;
  vendor: string | null;
  amount: number;
  currency: string;
  dueDate: string; // YYYY-MM-DD
  isRecurring: boolean;
  frequency: Recurrence | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  paymentMethod: PaymentMethod;
  status: BillStatus;
  paidAt: string | null;
  notes: string | null;
  isOverdue: boolean;
  daysUntilDue: number;
  createdAt: string;
  updatedAt: string;
}

const BillSchema = z.object({
  title: z.string().trim().min(1, "Bill title is required").max(120),
  vendor: z.string().trim().max(100).optional().nullable(),
  amount: z.coerce.number().positive("Amount must be greater than 0").max(1_000_000_000),
  dueDate: z.string().min(1, "Due date is required"),
  isRecurring: z.boolean().default(false),
  frequency: z.nativeEnum(Recurrence).optional().nullable(),
  categoryId: z.string().optional().nullable(),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  notes: z.string().trim().max(500).optional().nullable(),
});

function computeNextDueDate(currentDueDate: Date, frequency: Recurrence): Date {
  const next = new Date(currentDueDate);
  if (frequency === Recurrence.DAILY) {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (frequency === Recurrence.WEEKLY) {
    next.setUTCDate(next.getUTCDate() + 7);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}

export async function getBills(): Promise<SerializedBill[]> {
  const session = await auth();
  if (!session?.user?.id) return [];

  const groupId = await getActiveGroupId(session.user.id);

  const bills = await prisma.bill.findMany({
    where: {
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    include: {
      category: {
        select: { id: true, name: true, color: true },
      },
    },
    orderBy: [
      { status: "asc" }, // UNPAID first, then PAID
      { dueDate: "asc" },
    ],
  });

  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  return bills.map((b) => {
    const dueUtc = Date.UTC(
      b.dueDate.getUTCFullYear(),
      b.dueDate.getUTCMonth(),
      b.dueDate.getUTCDate()
    );
    const daysUntilDue = Math.round((dueUtc - todayUtc) / (1000 * 60 * 60 * 24));
    const isOverdue = b.status === BillStatus.UNPAID && daysUntilDue < 0;

    return {
      id: b.id,
      userId: b.userId,
      groupId: b.groupId,
      title: b.title,
      vendor: b.vendor,
      amount: Number(b.amount),
      currency: b.currency,
      dueDate: b.dueDate.toISOString().split("T")[0],
      isRecurring: b.isRecurring,
      frequency: b.frequency,
      categoryId: b.categoryId,
      categoryName: b.category?.name ?? null,
      categoryColor: b.category?.color ?? null,
      paymentMethod: b.paymentMethod,
      status: b.status,
      paidAt: b.paidAt ? b.paidAt.toISOString() : null,
      notes: b.notes,
      isOverdue,
      daysUntilDue,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    };
  });
}

export async function createBill(input: z.infer<typeof BillSchema>) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const parsed = BillSchema.parse(input);
  const groupId = await getActiveGroupId(session.user.id);

  const dueDateObj = new Date(`${parsed.dueDate}T00:00:00.000Z`);
  if (Number.isNaN(dueDateObj.getTime())) {
    throw new Error("Invalid due date");
  }

  let validCategoryId: string | null = null;
  if (parsed.categoryId) {
    const cat = await prisma.category.findFirst({
      where: {
        id: parsed.categoryId,
        type: TransactionType.EXPENSE,
        OR: [{ userId: session.user.id }, { isSystem: true }],
      },
      select: { id: true },
    });
    if (cat) validCategoryId = cat.id;
  }

  const bill = await prisma.bill.create({
    data: {
      userId: session.user.id,
      groupId,
      title: parsed.title,
      vendor: parsed.vendor || null,
      amount: parsed.amount,
      dueDate: dueDateObj,
      isRecurring: parsed.isRecurring,
      frequency: parsed.isRecurring ? parsed.frequency || Recurrence.MONTHLY : null,
      categoryId: validCategoryId,
      paymentMethod: parsed.paymentMethod,
      notes: parsed.notes || null,
    },
  });

  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { success: true, id: bill.id };
}

export async function updateBill(id: string, input: z.infer<typeof BillSchema>) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const parsed = BillSchema.parse(input);
  const groupId = await getActiveGroupId(session.user.id);

  const existing = await prisma.bill.findFirst({
    where: {
      id,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    select: { id: true },
  });
  if (!existing) throw new Error("Bill not found");

  const dueDateObj = new Date(`${parsed.dueDate}T00:00:00.000Z`);
  if (Number.isNaN(dueDateObj.getTime())) {
    throw new Error("Invalid due date");
  }

  let validCategoryId: string | null = null;
  if (parsed.categoryId) {
    const cat = await prisma.category.findFirst({
      where: {
        id: parsed.categoryId,
        type: TransactionType.EXPENSE,
        OR: [{ userId: session.user.id }, { isSystem: true }],
      },
      select: { id: true },
    });
    if (cat) validCategoryId = cat.id;
  }

  await prisma.bill.update({
    where: { id },
    data: {
      title: parsed.title,
      vendor: parsed.vendor || null,
      amount: parsed.amount,
      dueDate: dueDateObj,
      isRecurring: parsed.isRecurring,
      frequency: parsed.isRecurring ? parsed.frequency || Recurrence.MONTHLY : null,
      categoryId: validCategoryId,
      paymentMethod: parsed.paymentMethod,
      notes: parsed.notes || null,
    },
  });

  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function markBillAsPaid(
  id: string,
  options?: {
    recordExpense?: boolean;
    paymentMethod?: PaymentMethod;
    paidDate?: string;
  }
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const groupId = await getActiveGroupId(userId);

  const bill = await prisma.bill.findFirst({
    where: {
      id,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
  });

  if (!bill) throw new Error("Bill not found");
  if (bill.status === BillStatus.PAID) {
    return { success: true, alreadyPaid: true };
  }

  const recordExpense = options?.recordExpense ?? true;
  const paymentMethod = options?.paymentMethod ?? bill.paymentMethod;
  const paidAtDate = options?.paidDate ? new Date(`${options.paidDate}T00:00:00.000Z`) : new Date();

  let expenseCategoryId = bill.categoryId;
  if (recordExpense && !expenseCategoryId) {
    // Fallback to a Bills/Utilities or first EXPENSE category for the user
    const fallbackCategory = await prisma.category.findFirst({
      where: {
        type: TransactionType.EXPENSE,
        isArchived: false,
        OR: [{ userId: session.user.id }, { isSystem: true }],
      },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      select: { id: true },
    });
    expenseCategoryId = fallbackCategory?.id ?? null;
  }

  await prisma.$transaction(async (tx) => {
    await tx.bill.update({
      where: { id: bill.id },
      data: {
        status: BillStatus.PAID,
        paidAt: paidAtDate,
        paymentMethod,
      },
    });

    if (recordExpense && expenseCategoryId) {
      const amountNum = Number(bill.amount);
      const encryptedAmount = encrypt(amountNum.toFixed(2), userId);
      await tx.transaction.create({
        data: {
          userId,
          groupId: bill.groupId ?? groupId,
          type: TransactionType.EXPENSE,
          amount: bill.amount,
          encryptedAmount,
          currency: bill.currency,
          categoryId: expenseCategoryId,
          date: paidAtDate,
          description: bill.vendor ? `Bill Paid: ${bill.title} (${bill.vendor})` : `Bill Paid: ${bill.title}`,
          paymentMethod,
        },
      });
    }

    if (bill.isRecurring) {
      const freq = bill.frequency ?? Recurrence.MONTHLY;
      const nextDueDate = computeNextDueDate(bill.dueDate, freq);
      await tx.bill.create({
        data: {
          userId: bill.userId,
          groupId: bill.groupId,
          title: bill.title,
          vendor: bill.vendor,
          amount: bill.amount,
          currency: bill.currency,
          dueDate: nextDueDate,
          isRecurring: true,
          frequency: freq,
          categoryId: bill.categoryId,
          paymentMethod: bill.paymentMethod,
          status: BillStatus.UNPAID,
          notes: bill.notes,
        },
      });
    }
  });

  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function reopenBill(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const groupId = await getActiveGroupId(userId);

  const existing = await prisma.bill.findFirst({
    where: {
      id,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    select: { id: true },
  });
  if (!existing) throw new Error("Bill not found");

  await prisma.bill.update({
    where: { id },
    data: {
      status: BillStatus.UNPAID,
      paidAt: null,
    },
  });

  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteBill(id: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const groupId = await getActiveGroupId(userId);

  const existing = await prisma.bill.findFirst({
    where: {
      id,
      OR: [
        { userId: session.user.id },
        { groupId: groupId ?? NO_GROUP },
      ],
    },
    select: { id: true },
  });
  if (!existing) throw new Error("Bill not found");

  await prisma.bill.delete({ where: { id } });

  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { success: true };
}
