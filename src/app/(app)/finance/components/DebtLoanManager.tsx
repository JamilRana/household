"use client";

import { useState, useMemo } from "react";
import {
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MoreVertical,
  Trash2,
  Check,
  Plus,
  RefreshCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SerializedDebt, settleDebt, deleteDebt } from "@/lib/actions/debts";
import { DebtModal } from "./DebtModal";
import { DebtPaymentModal } from "./DebtPaymentModal";
import { DebtType, DebtStatus } from "@prisma/client";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-provider";

interface DebtLoanManagerProps {
  initialDebts: SerializedDebt[];
}

export function DebtLoanManager({ initialDebts }: DebtLoanManagerProps) {
  const [debts, setDebts] = useState<SerializedDebt[]>(initialDebts);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "LENT" | "BORROWED">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SETTLED">("ACTIVE");
  const confirm = useConfirm();

  // Keep state in sync if initialDebts changes on server revalidation
  useMemo(() => {
    setDebts(initialDebts);
  }, [initialDebts]);

  // Aggregate Metrics
  const totalLentRemaining = debts
    .filter((d) => d.type === DebtType.LENT && d.status !== DebtStatus.SETTLED)
    .reduce((sum, d) => sum + d.remainingAmount, 0);

  const totalBorrowedRemaining = debts
    .filter((d) => d.type === DebtType.BORROWED && d.status !== DebtStatus.SETTLED)
    .reduce((sum, d) => sum + d.remainingAmount, 0);

  const netDebtPosition = totalLentRemaining - totalBorrowedRemaining;
  const activeCount = debts.filter((d) => d.status !== DebtStatus.SETTLED).length;
  const settledCount = debts.filter((d) => d.status === DebtStatus.SETTLED).length;

  // Filtered List
  const filteredDebts = debts.filter((d) => {
    const matchesSearch =
      d.personName.toLowerCase().includes(search.toLowerCase()) ||
      (d.description && d.description.toLowerCase().includes(search.toLowerCase()));

    const matchesType =
      typeFilter === "ALL" ||
      (typeFilter === "LENT" && d.type === DebtType.LENT) ||
      (typeFilter === "BORROWED" && d.type === DebtType.BORROWED);

    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "ACTIVE" && d.status !== DebtStatus.SETTLED) ||
      (statusFilter === "SETTLED" && d.status === DebtStatus.SETTLED);

    return matchesSearch && matchesType && matchesStatus;
  });

  const handleSettle = async (debt: SerializedDebt) => {
    if (
      !(await confirm({
        title: `Settle loan with ${debt.personName}?`,
        description: `This will mark the full remaining balance of ${formatMoney(debt.remainingAmount)} as paid and complete.`,
        confirmLabel: "Settle in Full",
      }))
    )
      return;

    try {
      await settleDebt(debt.id);
      toast.success(`Settled loan with ${debt.personName}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to settle loan");
    }
  };

  const handleDelete = async (debt: SerializedDebt) => {
    if (
      !(await confirm({
        title: `Delete record for ${debt.personName}?`,
        description: "This will remove the loan/borrow entry and any logged payment history.",
        confirmLabel: "Delete Record",
        destructive: true,
      }))
    )
      return;

    try {
      await deleteDebt(debt.id);
      toast.success("Record deleted");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete record");
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Metric Strip for Loans & Debts */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-card border border-rule/60 space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <ArrowDownLeft className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            I Am Owed (Receivable)
          </span>
          <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatMoney(totalLentRemaining)}
          </p>
          <p className="text-[11px] text-muted-foreground">Lent to others, to get back</p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-rule/60 space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <ArrowUpRight className="size-3.5 text-amber-500" />
            I Owe (Payable)
          </span>
          <p className="text-xl font-extrabold text-amber-500 tabular-nums">
            {formatMoney(totalBorrowedRemaining)}
          </p>
          <p className="text-[11px] text-muted-foreground">Borrowed, needs to be repaid</p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-rule/60 space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <HandCoins className="size-3.5 text-primary" />
            Net Debt Position
          </span>
          <p
            className={cn(
              "text-xl font-extrabold tabular-nums",
              netDebtPosition > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : netDebtPosition < 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-foreground"
            )}
          >
            {netDebtPosition >= 0 ? `+${formatMoney(netDebtPosition)}` : formatMoney(netDebtPosition)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {netDebtPosition >= 0 ? "Net positive (more owed to you)" : "Net negative (you owe more)"}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-rule/60 space-y-1">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-sky-500" />
            Active Records
          </span>
          <p className="text-xl font-extrabold text-foreground tabular-nums">{activeCount}</p>
          <p className="text-[11px] text-muted-foreground">{settledCount} fully settled</p>
        </div>
      </div>

      {/* Header and Quick Add Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="space-y-0.5">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <HandCoins className="size-4.5 text-primary" />
            Loans & Borrowed Money
          </h3>
          <p className="text-xs text-muted-foreground">
            Track money borrowed, loans granted, repayments, and returns.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <DebtModal
            initialType={DebtType.BORROWED}
            trigger={
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs font-semibold">
                <ArrowDownLeft className="size-3.5 text-amber-500" />
                <span>+ Borrow Money</span>
              </Button>
            }
          />
          <DebtModal
            initialType={DebtType.LENT}
            trigger={
              <Button size="sm" className="btn-heat h-8 gap-1.5 text-xs font-semibold">
                <ArrowUpRight className="size-3.5" />
                <span>+ Lend Money</span>
              </Button>
            }
          />
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by person name or note..."
            className="pl-8 h-8 text-xs bg-background/80"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {/* Type filters */}
          <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-rule/60 text-xs">
            <button
              onClick={() => setTypeFilter("ALL")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                typeFilter === "ALL" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              All
            </button>
            <button
              onClick={() => setTypeFilter("BORROWED")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                typeFilter === "BORROWED" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              I Owe
            </button>
            <button
              onClick={() => setTypeFilter("LENT")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                typeFilter === "LENT" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Owed to Me
            </button>
          </div>

          {/* Status filters */}
          <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-rule/60 text-xs">
            <button
              onClick={() => setStatusFilter("ACTIVE")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                statusFilter === "ACTIVE" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Active
            </button>
            <button
              onClick={() => setStatusFilter("SETTLED")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                statusFilter === "SETTLED" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Settled
            </button>
            <button
              onClick={() => setStatusFilter("ALL")}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                statusFilter === "ALL" ? "bg-background text-foreground shadow-sm font-semibold" : "text-muted-foreground hover:text-foreground"
              )}
            >
              All
            </button>
          </div>
        </div>
      </div>

      {/* Debts List */}
      {filteredDebts.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-xl border border-dashed border-rule/80 bg-muted/20 space-y-2">
          <HandCoins className="size-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">No loan or borrow records found</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {search || typeFilter !== "ALL" || statusFilter !== "ALL"
              ? "Try adjusting your search query or filters."
              : "Keep track of money you borrowed or lent to friends and family with partial or full repayments."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredDebts.map((debt) => {
            const isBorrow = debt.type === DebtType.BORROWED;
            const progress = Math.min(100, Math.round((debt.paidAmount / (debt.amount || 1)) * 100));

            return (
              <div
                key={debt.id}
                className={cn(
                  "p-4 rounded-xl border transition-all bg-card/70 hover:bg-card flex flex-col justify-between space-y-3",
                  debt.status === DebtStatus.SETTLED
                    ? "border-emerald-500/30 opacity-75"
                    : debt.isOverdue
                    ? "border-rose-500/40 shadow-[0_0_12px_-4px_rgba(244,63,94,0.2)]"
                    : "border-rule/70"
                )}
              >
                {/* Header row: Person Name + Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-foreground truncate">{debt.personName}</span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-2 py-0.2 rounded-full font-semibold border",
                          isBorrow
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                        )}
                      >
                        {isBorrow ? "I Owe (Borrowed)" : "Owes Me (Lent)"}
                      </Badge>

                      {debt.status === DebtStatus.SETTLED ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 rounded-full font-semibold bg-emerald-500/10 text-emerald-600 border-emerald-500/20 flex items-center gap-1"
                        >
                          <Check className="size-2.5" /> Settled
                        </Badge>
                      ) : debt.isOverdue ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 rounded-full font-semibold bg-rose-500/10 text-rose-600 border-rose-500/20 flex items-center gap-1"
                        >
                          <AlertTriangle className="size-2.5" /> Overdue
                        </Badge>
                      ) : null}
                    </div>

                    {debt.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{debt.description}</p>
                    )}
                  </div>

                  {/* Actions Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-7 rounded-lg text-muted-foreground">
                        <MoreVertical className="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40 rounded-xl">
                      {debt.status !== DebtStatus.SETTLED && (
                        <DropdownMenuItem onClick={() => handleSettle(debt)} className="text-xs font-medium cursor-pointer">
                          <CheckCircle2 className="size-3.5 mr-2 text-emerald-600" />
                          Settle in Full
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => handleDelete(debt)}
                        className="text-xs font-medium text-destructive focus:text-destructive cursor-pointer"
                      >
                        <Trash2 className="size-3.5 mr-2" />
                        Delete Record
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Progress bar and Balances */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {debt.status === DebtStatus.SETTLED
                        ? "Completed"
                        : `${progress}% resolved`}
                    </span>
                    <span className="font-extrabold text-foreground tabular-nums">
                      {formatMoney(debt.remainingAmount)}{" "}
                      <span className="text-[11px] font-normal text-muted-foreground">
                        / {formatMoney(debt.amount)}
                      </span>
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        debt.status === DebtStatus.SETTLED
                          ? "bg-emerald-500"
                          : isBorrow
                          ? "bg-amber-500"
                          : "bg-emerald-600"
                      )}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* Footer: Due date + Primary Action button */}
                <div className="flex items-center justify-between pt-2 border-t border-rule/40 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                    <Calendar className="size-3 shrink-0" />
                    <span>
                      {debt.dueDate ? `Due: ${debt.dueDate}` : `Added: ${debt.createdAt.split("T")[0]}`}
                    </span>
                  </div>

                  {debt.status !== DebtStatus.SETTLED ? (
                    <DebtPaymentModal debt={debt} />
                  ) : (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Check className="size-3" /> Fully Returned
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
