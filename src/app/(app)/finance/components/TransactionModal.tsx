"use client";

import { useState, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { TransactionType, PaymentMethod } from "@prisma/client";
import { createTransaction, createTransactionsBatch } from "@/lib/actions/finance";
import { DEFAULT_CURRENCY, formatMoney, getCurrencySymbol } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, ListPlus, FileText, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const formSchema = z.object({
  type: z.nativeEnum(TransactionType),
  amount: z.string().min(1, "Amount is required"),
  categoryId: z.string().min(1, "Category is required"),
  date: z.string().min(1, "Date is required"),
  description: z.string().optional(),
  paymentMethod: z.nativeEnum(PaymentMethod),
});

interface BatchItemRow {
  id: string;
  description: string;
  amount: string;
  categoryId: string;
  customCategory: boolean;
}

function createEmptyRow(defaultCategoryId = ""): BatchItemRow {
  return {
    id: crypto.randomUUID(),
    description: "",
    amount: "",
    categoryId: defaultCategoryId,
    customCategory: false,
  };
}

export function TransactionModal({ categories }: { categories: any[] }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [entryMode, setEntryMode] = useState<"single" | "multiple">("single");

  // Single-entry form
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CASH,
      date: new Date().toISOString().split("T")[0],
      amount: "",
      categoryId: "",
      description: "",
    },
  });

  // Multi-entry state
  const [batchType, setBatchType] = useState<TransactionType>(TransactionType.EXPENSE);
  const [batchDate, setBatchDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [batchPaymentMethod, setBatchPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [combineIntoSingle, setCombineIntoSingle] = useState(false);
  const [batchRows, setBatchRows] = useState<BatchItemRow[]>(() => [
    createEmptyRow(),
    createEmptyRow(),
  ]);

  const selectedType = entryMode === "single" ? form.watch("type") : batchType;
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === selectedType),
    [categories, selectedType]
  );
  const availableCategories = filteredCategories.length > 0 ? filteredCategories : categories;

  const categoryMap = useMemo(() => {
    return Object.fromEntries(categories.map((c) => [c.id, c.name]));
  }, [categories]);

  const batchSummary = useMemo(() => {
    let validCount = 0;
    let total = 0;
    for (const row of batchRows) {
      const parsed = parseFloat(row.amount);
      if (!isNaN(parsed) && parsed > 0) {
        validCount++;
        total += parsed;
      }
    }
    return { validCount, total };
  }, [batchRows]);

  function resetBatchState() {
    setBatchType(TransactionType.EXPENSE);
    setBatchDate(new Date().toISOString().split("T")[0]);
    setBatchPaymentMethod(PaymentMethod.CASH);
    setDefaultCategoryId("");
    setCombineIntoSingle(false);
    setBatchRows([createEmptyRow(), createEmptyRow()]);
  }

  function handleDefaultCategoryChange(newCatId: string) {
    setDefaultCategoryId(newCatId);
    setBatchRows((prev) =>
      prev.map((row) =>
        row.customCategory ? row : { ...row, categoryId: newCatId }
      )
    );
  }

  function handleBatchTypeChange(newType: TransactionType) {
    setBatchType(newType);
    setDefaultCategoryId("");
    setBatchRows((prev) =>
      prev.map((row) => ({ ...row, categoryId: "", customCategory: false }))
    );
  }

  function updateRow(id: string, patch: Partial<BatchItemRow>) {
    setBatchRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function addRow() {
    setBatchRows((prev) => [...prev, createEmptyRow(defaultCategoryId)]);
  }

  function removeRow(id: string) {
    setBatchRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  }

  async function onSubmitSingle(values: z.infer<typeof formSchema>) {
    setLoading(true);
    try {
      await createTransaction({
        ...values,
        amount: parseFloat(values.amount),
        date: new Date(values.date),
        currency: DEFAULT_CURRENCY,
        isRecurring: false,
      });
      toast.success("Transaction recorded");
      setOpen(false);
      form.reset({
        type: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.CASH,
        date: new Date().toISOString().split("T")[0],
        amount: "",
        categoryId: "",
        description: "",
      });
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || "Failed to save transaction");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitBatch(e: React.FormEvent) {
    e.preventDefault();

    // Filter out completely blank rows (no amount & no description)
    const nonEmptyRows = batchRows.filter(
      (r) => r.amount.trim() !== "" || r.description.trim() !== ""
    );

    if (nonEmptyRows.length === 0) {
      toast.error("Please enter at least one item with an amount");
      return;
    }

    const parsedItems: { amount: number; categoryId: string; description?: string }[] = [];
    for (let i = 0; i < nonEmptyRows.length; i++) {
      const row = nonEmptyRows[i];
      const numAmount = parseFloat(row.amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        toast.error(`Item #${i + 1}: Please enter a valid amount greater than 0`);
        return;
      }
      const catId = row.categoryId || defaultCategoryId;
      if (!catId) {
        toast.error(`Item #${i + 1}: Please select a category or set a Default Category`);
        return;
      }
      parsedItems.push({
        amount: numAmount,
        categoryId: catId,
        description: row.description.trim() || undefined,
      });
    }

    if (!batchDate) {
      toast.error("Please select a date");
      return;
    }

    setLoading(true);
    try {
      if (combineIntoSingle) {
        const totalAmount = parsedItems.reduce((sum, item) => sum + item.amount, 0);
        const targetCategoryId = defaultCategoryId || parsedItems[0].categoryId;
        const summaryDesc = parsedItems
          .map((item) =>
            item.description
              ? `${item.description} (${item.amount})`
              : `${getCurrencySymbol()}${item.amount}`
          )
          .join(", ");

        await createTransaction({
          type: batchType,
          amount: totalAmount,
          currency: DEFAULT_CURRENCY,
          categoryId: targetCategoryId,
          date: new Date(batchDate),
          description: summaryDesc,
          paymentMethod: batchPaymentMethod,
          isRecurring: false,
        });
        toast.success(`Saved combined entry (${parsedItems.length} items)`);
      } else {
        const res = await createTransactionsBatch({
          type: batchType,
          currency: DEFAULT_CURRENCY,
          date: new Date(batchDate),
          paymentMethod: batchPaymentMethod,
          items: parsedItems,
        });
        toast.success(`Recorded ${res.count} items`);
      }

      setOpen(false);
      resetBatchState();
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || "Failed to save items");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm" className="h-8 sm:h-9 text-xs font-medium gap-1.5 shadow-2xs">
            <Plus className="size-3.5" />
            <span>Add Transaction</span>
          </Button>
        }
      />
      <DialogContent
        className={cn(
          "w-full p-5 sm:p-6 rounded-xl border border-border bg-card shadow-lg max-h-[90vh] overflow-y-auto transition-all",
          entryMode === "multiple" ? "sm:max-w-2xl" : "sm:max-w-md"
        )}
      >
        <DialogHeader className="space-y-1 pb-2">
          <DialogTitle className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
            New Transaction
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Record a single entry or add multiple shopping items at once.
          </DialogDescription>
        </DialogHeader>

        {/* Entry Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1 border border-border/60">
          <button
            type="button"
            onClick={() => setEntryMode("single")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all",
              entryMode === "single"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <FileText className="size-3.5" />
            <span>Single Entry</span>
          </button>
          <button
            type="button"
            onClick={() => setEntryMode("multiple")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all",
              entryMode === "multiple"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ShoppingBag className="size-3.5" />
            <span>Multiple Items (Shopping)</span>
          </button>
        </div>

        {entryMode === "single" ? (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitSingle)} className="space-y-4 pt-2">
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground">Type</FormLabel>
                    <Select
                      items={{ EXPENSE: "Expense", INCOME: "Income", TRANSFER: "Transfer" }}
                      onValueChange={field.onChange}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select type">
                            {(val) =>
                              val === "EXPENSE"
                                ? "Expense"
                                : val === "INCOME"
                                ? "Income"
                                : val === "TRANSFER"
                                ? "Transfer"
                                : val
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={TransactionType.EXPENSE}>Expense</SelectItem>
                        <SelectItem value={TransactionType.INCOME}>Income</SelectItem>
                        <SelectItem value={TransactionType.TRANSFER}>Transfer</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-medium text-foreground">
                        Amount ({getCurrencySymbol()})
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          {...field}
                          className="h-9 font-mono"
                        />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-medium text-foreground">Category</FormLabel>
                      <Select items={categoryMap} onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Select category">
                              {(val) => {
                                const cat = categories.find((c) => c.id === val);
                                if (!cat) return null;
                                return (
                                  <div className="flex items-center gap-2">
                                    <div
                                      className="size-2 rounded-full shrink-0"
                                      style={{ backgroundColor: cat.color }}
                                    />
                                    <span className="truncate">{cat.name}</span>
                                  </div>
                                );
                              }}
                            </SelectValue>
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {availableCategories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id} label={cat.name}>
                              <div className="flex items-center gap-2">
                                <div
                                  className="size-2 rounded-full shrink-0"
                                  style={{ backgroundColor: cat.color }}
                                />
                                <span className="truncate">{cat.name}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-medium text-foreground">Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} className="h-9" />
                      </FormControl>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-medium text-foreground">Payment Method</FormLabel>
                      <Select
                        items={{
                          CASH: "Cash",
                          CREDIT_CARD: "Credit Card",
                          DEBIT_CARD: "Debit Card",
                          BANK_TRANSFER: "Bank Transfer",
                          DIGITAL_WALLET: "Digital Wallet",
                          OTHER: "Other",
                        }}
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Select method">
                              {(val) =>
                                val === "CASH"
                                  ? "Cash"
                                  : val === "CREDIT_CARD"
                                  ? "Credit Card"
                                  : val === "DEBIT_CARD"
                                  ? "Debit Card"
                                  : val === "BANK_TRANSFER"
                                  ? "Bank Transfer"
                                  : val === "DIGITAL_WALLET"
                                  ? "Digital Wallet"
                                  : val === "OTHER"
                                  ? "Other"
                                  : val
                              }
                            </SelectValue>
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={PaymentMethod.CASH}>Cash</SelectItem>
                          <SelectItem value={PaymentMethod.CREDIT_CARD}>Credit Card</SelectItem>
                          <SelectItem value={PaymentMethod.DEBIT_CARD}>Debit Card</SelectItem>
                          <SelectItem value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</SelectItem>
                          <SelectItem value={PaymentMethod.DIGITAL_WALLET}>Digital Wallet</SelectItem>
                          <SelectItem value={PaymentMethod.OTHER}>Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground">
                      Description <span className="text-muted-foreground font-normal">(optional)</span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="What was this transaction for?" {...field} className="h-9" />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOpen(false)}
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={loading}>
                  {loading ? "Saving..." : "Save Transaction"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        ) : (
          <form onSubmit={onSubmitBatch} className="space-y-4 pt-2">
            {/* Shared Header Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg border border-border bg-muted/30">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Type</label>
                <select
                  value={batchType}
                  onChange={(e) => handleBatchTypeChange(e.target.value as TransactionType)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs shadow-2xs"
                >
                  <option value={TransactionType.EXPENSE}>Expense</option>
                  <option value={TransactionType.INCOME}>Income</option>
                  <option value={TransactionType.TRANSFER}>Transfer</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Date</label>
                <Input
                  type="date"
                  value={batchDate}
                  onChange={(e) => setBatchDate(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Payment</label>
                <select
                  value={batchPaymentMethod}
                  onChange={(e) => setBatchPaymentMethod(e.target.value as PaymentMethod)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs shadow-2xs"
                >
                  <option value={PaymentMethod.CASH}>Cash</option>
                  <option value={PaymentMethod.DIGITAL_WALLET}>Digital Wallet</option>
                  <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                  <option value={PaymentMethod.DEBIT_CARD}>Debit Card</option>
                  <option value={PaymentMethod.CREDIT_CARD}>Credit Card</option>
                  <option value={PaymentMethod.OTHER}>Other</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">Default Category</label>
                <select
                  value={defaultCategoryId}
                  onChange={(e) => handleDefaultCategoryChange(e.target.value)}
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs shadow-2xs"
                >
                  <option value="">Select default...</option>
                  {availableCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Items Table / Rows */}
            <div className="space-y-2">
              <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span className="col-span-5">Item / Description</span>
                <span className="col-span-3">Amount ({getCurrencySymbol()})</span>
                <span className="col-span-3">Category</span>
                <span className="col-span-1 text-right"></span>
              </div>

              <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-1">
                {batchRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 gap-2 items-center p-2 sm:p-1.5 rounded-lg border border-border/70 bg-background"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <Input
                        placeholder={`Item #${idx + 1} (e.g. Milk, Rice)`}
                        value={row.description}
                        onChange={(e) => updateRow(row.id, { description: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={row.amount}
                        onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && idx === batchRows.length - 1) {
                            e.preventDefault();
                            addRow();
                          }
                        }}
                        className="h-8 text-xs font-mono"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3">
                      <select
                        value={row.categoryId}
                        onChange={(e) =>
                          updateRow(row.id, {
                            categoryId: e.target.value,
                            customCategory: true,
                          })
                        }
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs shadow-2xs"
                      >
                        <option value="">Category...</option>
                        {availableCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={batchRows.length <= 1}
                        onClick={() => removeRow(row.id)}
                        className="h-8 w-8 text-muted-foreground hover:text-rose-600"
                        title="Remove item"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                  className="h-8 text-xs gap-1.5"
                >
                  <ListPlus className="size-3.5" />
                  <span>Add Another Item</span>
                </Button>

                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={combineIntoSingle}
                    onChange={(e) => setCombineIntoSingle(e.target.checked)}
                    className="rounded border-input text-primary focus:ring-primary"
                  />
                  <span>Combine into 1 single receipt entry</span>
                </label>
              </div>
            </div>

            {/* Live Summary Bar */}
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground font-medium">
                Ready to save:{" "}
                <strong className="text-foreground">{batchSummary.validCount}</strong>{" "}
                {batchSummary.validCount === 1 ? "item" : "items"}
              </span>
              <span className="text-sm font-bold tabular-nums text-foreground">
                Total: {formatMoney(batchSummary.total)}
              </span>
            </div>

            <DialogFooter className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={loading}>
                {loading
                  ? "Saving..."
                  : combineIntoSingle
                  ? "Save Combined Entry"
                  : `Save ${batchSummary.validCount || ""} Items`}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
