"use client";

import { useState } from "react";
import {
  Receipt,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Repeat,
  Pencil,
  Trash2,
  RotateCcw,
  Calendar,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SerializedBill,
  markBillAsPaid,
  reopenBill,
  deleteBill,
} from "@/lib/actions/bills";
import { BillModal } from "./BillModal";
import { formatMoney } from "@/lib/format";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { BillStatus, TransactionType } from "@prisma/client";

interface CategoryOption {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
}

interface BillManagerProps {
  initialBills: SerializedBill[];
  categories: CategoryOption[];
}

type FilterTab = "ALL" | "UNPAID" | "OVERDUE" | "PAID";

export function BillManager({ initialBills, categories }: BillManagerProps) {
  const [filter, setFilter] = useState<FilterTab>("UNPAID");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingBill, setEditingBill] = useState<SerializedBill | null>(null);
  const [recordExpenseOnPay, setRecordExpenseOnPay] = useState(true);

  const unpaidBills = initialBills.filter((b) => b.status === BillStatus.UNPAID);
  const overdueBills = unpaidBills.filter((b) => b.isOverdue);
  const dueSoonBills = unpaidBills.filter((b) => !b.isOverdue && b.daysUntilDue <= 7);
  const paidBills = initialBills.filter((b) => b.status === BillStatus.PAID);

  const totalUnpaidAmount = unpaidBills.reduce((s, b) => s + b.amount, 0);
  const totalOverdueAmount = overdueBills.reduce((s, b) => s + b.amount, 0);
  const totalDueSoonAmount = dueSoonBills.reduce((s, b) => s + b.amount, 0);
  const totalPaidAmount = paidBills.reduce((s, b) => s + b.amount, 0);

  const filteredBills = initialBills.filter((b) => {
    if (filter === "UNPAID") return b.status === BillStatus.UNPAID;
    if (filter === "OVERDUE") return b.isOverdue;
    if (filter === "PAID") return b.status === BillStatus.PAID;
    return true;
  });

  const handleMarkPaid = async (bill: SerializedBill) => {
    setBusyId(bill.id);
    try {
      await markBillAsPaid(bill.id, { recordExpense: recordExpenseOnPay });
      toast.success(
        bill.isRecurring
          ? `Marked "${bill.title}" paid & scheduled next cycle`
          : `Marked "${bill.title}" as paid`
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to mark bill as paid");
    } finally {
      setBusyId(null);
    }
  };

  const handleReopen = async (bill: SerializedBill) => {
    setBusyId(bill.id);
    try {
      await reopenBill(bill.id);
      toast.success(`Moved "${bill.title}" back to unpaid`);
    } catch (err: any) {
      toast.error(err.message || "Failed to reopen bill");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (bill: SerializedBill) => {
    setBusyId(bill.id);
    try {
      await deleteBill(bill.id);
      toast.success(`Deleted "${bill.title}"`);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete bill");
    } finally {
      setBusyId(null);
    }
  };

  const getDueBadge = (bill: SerializedBill) => {
    if (bill.status === BillStatus.PAID) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          Paid
        </span>
      );
    }
    if (bill.isOverdue) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
          <AlertTriangle className="h-3 w-3" />
          Overdue by {Math.abs(bill.daysUntilDue)}d
        </span>
      );
    }
    if (bill.daysUntilDue === 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
          <Clock className="h-3 w-3" />
          Due Today
        </span>
      );
    }
    if (bill.daysUntilDue <= 7) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
          <Clock className="h-3 w-3" />
          Due in {bill.daysUntilDue}d
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        <Calendar className="h-3 w-3" />
        In {bill.daysUntilDue}d
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-amber-600" />
            <h2 className="text-base font-bold text-foreground">Due & Bill Management</h2>
            {overdueBills.length > 0 && (
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-400">
                {overdueBills.length} Overdue
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track upcoming bills, rent, utilities, and recurring payment dues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={recordExpenseOnPay}
              onChange={(e) => setRecordExpenseOnPay(e.target.checked)}
              className="rounded border-input text-primary focus:ring-primary"
            />
            <span>Log expense when paid</span>
          </label>
          <BillModal categories={categories} />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-rule bg-muted/20 p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Total Unpaid Dues
          </span>
          <div className="mt-1 text-lg font-bold tabular-nums text-foreground">
            {formatMoney(totalUnpaidAmount)}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {unpaidBills.length} pending bill{unpaidBills.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
            Overdue
          </span>
          <div className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {formatMoney(totalOverdueAmount)}
          </div>
          <span className="text-[11px] text-rose-700/80 dark:text-rose-400/80">
            {overdueBills.length} past due date
          </span>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            Due Within 7 Days
          </span>
          <div className="mt-1 text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatMoney(totalDueSoonAmount)}
          </div>
          <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
            {dueSoonBills.length} upcoming soon
          </span>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Settled / Paid
          </span>
          <div className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatMoney(totalPaidAmount)}
          </div>
          <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
            {paidBills.length} completed
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: "UNPAID", label: `Unpaid (${unpaidBills.length})` },
            { key: "OVERDUE", label: `Overdue (${overdueBills.length})` },
            { key: "PAID", label: `Paid (${paidBills.length})` },
            { key: "ALL", label: `All (${initialBills.length})` },
          ] as { key: FilterTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
              filter === tab.key
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Bills List */}
      {filteredBills.length === 0 ? (
        <div className="rounded-xl border border-dashed border-rule py-10 text-center">
          <Receipt className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-sm font-medium text-foreground">No bills in this view</p>
          <p className="text-xs text-muted-foreground mt-1">
            Add utility bills, rent, or recurring dues to track payment deadlines.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-rule rounded-xl border border-rule overflow-hidden">
          {filteredBills.map((bill) => {
            const isBusy = busyId === bill.id;
            return (
              <div
                key={bill.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 transition-colors hover:bg-muted/30",
                  bill.isOverdue && "bg-rose-500/[0.03]"
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-sm font-bold text-foreground",
                        bill.status === BillStatus.PAID && "line-through text-muted-foreground"
                      )}
                    >
                      {bill.title}
                    </span>
                    {bill.vendor && (
                      <span className="text-xs text-muted-foreground">• {bill.vendor}</span>
                    )}
                    {getDueBadge(bill)}
                    {bill.isRecurring && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        <Repeat className="h-2.5 w-2.5" />
                        {bill.frequency || "MONTHLY"}
                      </span>
                    )}
                    {bill.categoryName && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rule px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: bill.categoryColor || "#64748b" }}
                        />
                        {bill.categoryName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>Due: {bill.dueDate}</span>
                    <span>Method: {bill.paymentMethod.replace("_", " ")}</span>
                    {bill.notes && <span className="truncate max-w-md">— {bill.notes}</span>}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <span className="text-base font-bold tabular-nums text-foreground">
                    {formatMoney(bill.amount)}
                  </span>

                  <div className="flex items-center gap-1">
                    {bill.status === BillStatus.UNPAID ? (
                      <Button
                        size="sm"
                        variant="default"
                        disabled={isBusy}
                        onClick={() => handleMarkPaid(bill)}
                        className="h-8 px-2.5 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Mark Paid
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleReopen(bill)}
                        className="h-8 px-2.5 text-xs gap-1"
                        title="Reopen as unpaid"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Unpay
                      </Button>
                    )}

                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => setEditingBill(bill)}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      title="Edit bill"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleDelete(bill)}
                      className="h-8 w-8 text-muted-foreground hover:text-rose-600"
                      title="Delete bill"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      <BillModal
        categories={categories}
        bill={editingBill}
        open={!!editingBill}
        onOpenChange={(open) => {
          if (!open) setEditingBill(null);
        }}
      />
    </div>
  );
}
