"use client";

import { useState } from "react";
import { Plus, HandCoins, ArrowUpRight, ArrowDownLeft, Calendar, Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { createDebt } from "@/lib/actions/debts";
import { toast } from "sonner";
import { getCurrencySymbol } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DebtType } from "@prisma/client";

interface DebtModalProps {
  initialType?: DebtType;
  trigger?: React.ReactNode;
}

export function DebtModal({ initialType = DebtType.BORROWED, trigger }: DebtModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState<DebtType>(initialType);
  const [personName, setPersonName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [syncFinance, setSyncFinance] = useState(true);

  const resetForm = () => {
    setType(initialType);
    setPersonName("");
    setAmount("");
    setDueDate("");
    setDescription("");
    setSyncFinance(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!personName.trim()) {
      toast.error("Please enter a person or institution name");
      return;
    }
    if (isNaN(numAmount) || numAmount <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }

    setLoading(true);
    try {
      await createDebt({
        type,
        personName: personName.trim(),
        amount: numAmount,
        dueDate: dueDate || null,
        description: description.trim() || null,
        syncFinance,
      });

      toast.success(
        type === DebtType.BORROWED
          ? `Recorded borrowed amount from ${personName.trim()}`
          : `Recorded loan given to ${personName.trim()}`
      );
      setOpen(false);
      resetForm();
    } catch (err: any) {
      toast.error(err.message || "Failed to record loan/debt");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="btn-heat gap-1.5 h-8 text-xs font-semibold">
            <HandCoins className="size-3.5" />
            <span>Add Loan / Borrow</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md p-6 rounded-2xl border border-rule/70 bg-card/95 backdrop-blur-xl">
        <DialogHeader className="space-y-1 pb-2">
          <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
            <HandCoins className="size-5 text-primary" />
            Record Loan or Borrowed Money
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Track money you lent to someone or borrowed from friends, family, or institutions.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Direction Selector: Lent vs Borrowed */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Transaction Type</Label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-muted/60 rounded-xl border border-rule/60">
              <button
                type="button"
                onClick={() => setType(DebtType.BORROWED)}
                className={cn(
                  "flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all",
                  type === DebtType.BORROWED
                    ? "bg-amber-500 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ArrowDownLeft className="size-3.5" />
                <span>I Borrowed (I Owe)</span>
              </button>

              <button
                type="button"
                onClick={() => setType(DebtType.LENT)}
                className={cn(
                  "flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all",
                  type === DebtType.LENT
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ArrowUpRight className="size-3.5" />
                <span>I Lent (They Owe Me)</span>
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground px-1">
              {type === DebtType.BORROWED
                ? "You received money that you will need to repay later."
                : "You gave money that you expect to get back later."}
            </p>
          </div>

          {/* Counterparty / Person Name */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">
              {type === DebtType.BORROWED ? "Borrowed From (Person / Bank)" : "Lent To (Person / Friend)"}
            </Label>
            <Input
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="e.g. Rahim, Brother, City Bank"
              required
              className="h-9 text-xs"
            />
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Amount ({getCurrencySymbol()})</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                {getCurrencySymbol()}
              </span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
                className="pl-8 h-9 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Due Date */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground flex items-center justify-between">
              <span>Expected Due Date</span>
              <span className="text-[10px] text-muted-foreground font-normal">Optional</span>
            </Label>
            <div className="relative">
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground flex items-center justify-between">
              <span>Notes / Purpose</span>
              <span className="text-[10px] text-muted-foreground font-normal">Optional</span>
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Urgent rent assistance, short term till Friday"
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          {/* Cash Flow Sync Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border border-rule/50">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-foreground">Sync with Cash Flow</span>
              <p className="text-[11px] text-muted-foreground">
                {type === DebtType.BORROWED
                  ? "Record as an Income transaction in your financial ledger"
                  : "Record as an Expense transaction in your financial ledger"}
              </p>
            </div>
            <input
              type="checkbox"
              checked={syncFinance}
              onChange={(e) => setSyncFinance(e.target.checked)}
              className="size-4 rounded accent-primary cursor-pointer"
            />
          </div>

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
              disabled={loading}
              className={cn(
                "h-8 text-xs font-semibold",
                type === DebtType.BORROWED ? "bg-amber-600 hover:bg-amber-700 text-white" : "btn-heat"
              )}
            >
              {loading ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : null}
              {type === DebtType.BORROWED ? "Record Borrowed" : "Record Loan"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
