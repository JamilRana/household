"use client";

import { useState, useEffect } from "react";
import { Receipt, Calendar, Loader2, Repeat, Plus } from "lucide-react";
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
import { createBill, updateBill, SerializedBill } from "@/lib/actions/bills";
import { toast } from "sonner";
import { getCurrencySymbol } from "@/lib/format";
import { PaymentMethod, Recurrence, TransactionType } from "@prisma/client";

interface CategoryOption {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
}

interface BillModalProps {
  categories: CategoryOption[];
  bill?: SerializedBill | null;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function BillModal({
  categories,
  bill,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: BillModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (val: boolean) => {
    if (!isControlled) setInternalOpen(val);
    onOpenChange?.(val);
  };

  const expenseCategories = categories.filter((c) => c.type === TransactionType.EXPENSE);

  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<Recurrence>(Recurrence.MONTHLY);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (bill) {
      setTitle(bill.title);
      setVendor(bill.vendor || "");
      setAmount(String(bill.amount));
      setDueDate(bill.dueDate);
      setCategoryId(bill.categoryId || "");
      setPaymentMethod(bill.paymentMethod);
      setIsRecurring(bill.isRecurring);
      setFrequency(bill.frequency || Recurrence.MONTHLY);
      setNotes(bill.notes || "");
    } else if (open) {
      const today = new Date().toISOString().split("T")[0];
      setTitle("");
      setVendor("");
      setAmount("");
      setDueDate(today);
      setCategoryId("");
      setPaymentMethod(PaymentMethod.CASH);
      setIsRecurring(false);
      setFrequency(Recurrence.MONTHLY);
      setNotes("");
    }
  }, [bill, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!title.trim()) {
      toast.error("Please enter a bill or due title");
      return;
    }
    if (isNaN(numAmount) || numAmount <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }
    if (!dueDate) {
      toast.error("Please select a due date");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        title: title.trim(),
        vendor: vendor.trim() || null,
        amount: numAmount,
        dueDate,
        isRecurring,
        frequency: isRecurring ? frequency : null,
        categoryId: categoryId || null,
        paymentMethod,
        notes: notes.trim() || null,
      };

      if (bill) {
        await updateBill(bill.id, payload);
        toast.success(`Updated bill "${title.trim()}"`);
      } else {
        await createBill(payload);
        toast.success(`Added due bill "${title.trim()}"`);
      }

      setOpen(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to save bill");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : !isControlled ? (
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1.5 font-semibold">
            <Receipt className="h-4 w-4 text-amber-600" />
            <span>Add Bill / Due</span>
          </Button>
        </DialogTrigger>
      ) : null}

      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-amber-600" />
            {bill ? "Edit Bill / Due" : "Add New Bill / Due"}
          </DialogTitle>
          <DialogDescription>
            Track utility bills, rent, subscriptions, or upcoming payment dues.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bill-title">Bill Title *</Label>
              <Input
                id="bill-title"
                placeholder="e.g. Electricity Bill, Internet"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-vendor">Payee / Provider</Label>
              <Input
                id="bill-vendor"
                placeholder="e.g. DESCO, Link3, Landlord"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bill-amount">Amount ({getCurrencySymbol("BDT")}) *</Label>
              <Input
                id="bill-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-due-date" className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                Due Date *
              </Label>
              <Input
                id="bill-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bill-category">Expense Category</Label>
              <select
                id="bill-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Auto / Default Expense</option>
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-method">Payment Method</Label>
              <select
                id="bill-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value={PaymentMethod.CASH}>Cash</option>
                <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                <option value={PaymentMethod.DIGITAL_WALLET}>Mobile / Digital Wallet (bKash/Nagad)</option>
                <option value={PaymentMethod.DEBIT_CARD}>Debit Card</option>
                <option value={PaymentMethod.CREDIT_CARD}>Credit Card</option>
                <option value={PaymentMethod.OTHER}>Other</option>
              </select>
            </div>
          </div>

          {/* Recurring Bill Toggle */}
          <div className="rounded-lg border border-rule bg-muted/30 p-3 space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Repeat className="h-4 w-4 text-primary" />
                Recurring Bill (Auto-schedule next cycle when paid)
              </span>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
            </label>

            {isRecurring && (
              <div className="flex items-center gap-2 pt-1">
                <Label htmlFor="bill-frequency" className="text-xs text-muted-foreground whitespace-nowrap">
                  Repeat Cycle:
                </Label>
                <select
                  id="bill-frequency"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as Recurrence)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-xs"
                >
                  <option value={Recurrence.MONTHLY}>Monthly</option>
                  <option value={Recurrence.WEEKLY}>Weekly</option>
                  <option value={Recurrence.DAILY}>Daily</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bill-notes">Notes (Optional)</Label>
            <Textarea
              id="bill-notes"
              placeholder="Account number, meter ID, or payment instructions..."
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="gap-1.5">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {bill ? "Save Changes" : "Add Bill / Due"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
