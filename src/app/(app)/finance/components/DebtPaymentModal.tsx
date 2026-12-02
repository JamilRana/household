"use client";

import { useState } from "react";
import { HandCoins, ArrowDownLeft, ArrowUpRight, History, Calendar, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordDebtPayment, SerializedDebt } from "@/lib/actions/debts";
import { toast } from "sonner";
import { formatMoney, getCurrencySymbol } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DebtType } from "@prisma/client";

interface DebtPaymentModalProps {
  debt: SerializedDebt;
  trigger?: React.ReactNode;
}

export function DebtPaymentModal({ debt, trigger }: DebtPaymentModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(debt.remainingAmount > 0 ? debt.remainingAmount.toString() : "");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  const [syncFinance, setSyncFinance] = useState(true);

  const isBorrow = debt.type === DebtType.BORROWED;
  const actionTitle = isBorrow ? "Repay Loan" : "Get Back Borrowed Money";
  const actionVerb = isBorrow ? "Repay" : "Collect Return";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }
    if (numAmount > debt.remainingAmount + 0.01) {
      toast.error(`Amount cannot exceed the remaining balance of ${formatMoney(debt.remainingAmount)}`);
      return;
    }

    setLoading(true);
    try {
      await recordDebtPayment({
        debtId: debt.id,
        amount: numAmount,
        date: date || null,
        notes: notes.trim() || null,
        syncFinance,
      });

      toast.success(
        isBorrow
          ? `Recorded repayment of ${formatMoney(numAmount)} to ${debt.personName}`
          : `Recorded collected amount of ${formatMoney(numAmount)} from ${debt.personName}`
      );
      setOpen(false);
      setNotes("");
    } catch (err: any) {
      toast.error(err.message || "Failed to record payment");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1 font-semibold">
            {isBorrow ? (
              <>
                <ArrowUpRight className="size-3 text-rose-500" />
                <span>Repay</span>
              </>
            ) : (
              <>
                <ArrowDownLeft className="size-3 text-emerald-500" />
                <span>Get Back</span>
              </>
            )}
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md p-6 rounded-2xl border border-rule/70 bg-card/95 backdrop-blur-xl">
        <DialogHeader className="space-y-1 pb-2">
          <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
            {isBorrow ? (
              <ArrowUpRight className="size-5 text-rose-500" />
            ) : (
              <ArrowDownLeft className="size-5 text-emerald-500" />
            )}
            {actionTitle} ({debt.personName})
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isBorrow
              ? `Record money you are paying back to ${debt.personName}.`
              : `Record money ${debt.personName} is returning to you.`}
          </DialogDescription>
        </DialogHeader>

        {/* Debt Status Banner */}
        <div className="p-3 rounded-xl bg-muted/50 border border-rule/50 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Original Total:</span>
            <span className="font-semibold text-foreground">{formatMoney(debt.amount)}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Already Paid / Settled:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {formatMoney(debt.paidAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-rule/40">
            <span className="font-bold text-foreground">Remaining Balance:</span>
            <span className="font-bold text-base text-primary">
              {formatMoney(debt.remainingAmount)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* Amount input & Quick full pay button */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium text-foreground">Amount ({getCurrencySymbol()})</Label>
              {debt.remainingAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(debt.remainingAmount.toString())}
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  Pay Full ({formatMoney(debt.remainingAmount)})
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                {getCurrencySymbol()}
              </span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={debt.remainingAmount}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
                className="pl-8 h-9 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Date */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Payment Date</Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="h-9 text-xs"
            />
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground flex items-center justify-between">
              <span>Notes / Reference</span>
              <span className="text-[10px] text-muted-foreground font-normal">Optional</span>
            </Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. bKash payment, cash handoff"
              className="h-9 text-xs"
            />
          </div>

          {/* Cash Flow Sync Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-rule/50">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-foreground">Sync with Cash Flow</span>
              <p className="text-[11px] text-muted-foreground">
                {isBorrow
                  ? "Record as an Expense in your ledger"
                  : "Record as an Income in your ledger"}
              </p>
            </div>
            <input
              type="checkbox"
              checked={syncFinance}
              onChange={(e) => setSyncFinance(e.target.checked)}
              className="size-4 rounded accent-primary cursor-pointer"
            />
          </div>

          {/* Prior payment history if any */}
          {debt.payments.length > 0 && (
            <div className="pt-2 border-t border-rule/50 space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                <History className="size-3" /> Prior Payment Records ({debt.payments.length})
              </span>
              <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                {debt.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-[11px] px-2.5 py-1 rounded bg-muted/30 border border-rule/30"
                  >
                    <span>{p.date}</span>
                    <span className="text-muted-foreground truncate max-w-[120px]">{p.notes || "Payment"}</span>
                    <span className="font-bold text-foreground">{formatMoney(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loading || !amount || parseFloat(amount) <= 0}
              className={cn(
                "h-8 text-xs font-semibold text-white",
                isBorrow ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
              )}
            >
              {loading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
              {actionVerb}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
