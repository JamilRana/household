"use client";

import { useState, useMemo } from "react";
import { formatMoney } from "@/lib/format";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  PieChart as PieIcon,
  Activity,
  Target,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FinanceChartProps {
  data?: any[]; // For backward compatibility
  breakdown?: Array<{
    key: string;
    month: string;
    year: number;
    income: number;
    expense: number;
    balance: number;
  }>;
  transactions?: any[];
  budgets?: any[];
  stats?: any;
}

type ChartView = "CASH_FLOW" | "CATEGORIES" | "BUDGETS";
type TimeRange = "3M" | "6M" | "12M" | "ALL";

const PALETTE = [
  "#10B981", // emerald
  "#3B82F6", // blue
  "#F59E0B", // amber
  "#8B5CF6", // purple
  "#EC4899", // pink
  "#06B6D4", // cyan
  "#F97316", // orange
  "#64748B", // slate
];

export function FinanceChart({
  data,
  breakdown: propBreakdown,
  transactions = [],
  budgets = [],
  stats,
}: FinanceChartProps) {
  const [view, setView] = useState<ChartView>("CASH_FLOW");
  const [timeRange, setTimeRange] = useState<TimeRange>("6M");

  // Normalized monthly breakdown
  const rawBreakdown = propBreakdown || (Array.isArray(data) && data[0]?.month ? data : []);

  // Chronologically sorted timeline for AreaChart (oldest to newest)
  const timelineData = useMemo(() => {
    if (!rawBreakdown || rawBreakdown.length === 0) return [];

    const sorted = [...rawBreakdown].sort((a, b) => a.key.localeCompare(b.key));
    const count =
      timeRange === "3M" ? 3 : timeRange === "6M" ? 6 : timeRange === "12M" ? 12 : sorted.length;

    return sorted.slice(-count).map((item) => ({
      key: item.key,
      name: `${item.month.slice(0, 3)} '${String(item.year).slice(2)}`,
      fullMonth: `${item.month} ${item.year}`,
      income: Number(item.income) || 0,
      expense: Number(item.expense) || 0,
      balance: Number(item.balance) || 0,
    }));
  }, [rawBreakdown, timeRange]);

  // Category expense breakdown computed from transactions
  const categoryData = useMemo(() => {
    // If transactions are provided, aggregate from transactions
    if (transactions.length > 0) {
      const expenses = transactions.filter((t) => t.type === "EXPENSE");
      const map: Record<string, { name: string; value: number; color: string }> = {};

      for (const t of expenses) {
        const catName = t.category?.name || "Uncategorized";
        const catColor = t.category?.color || PALETTE[Object.keys(map).length % PALETTE.length];
        const amt = Number(t.amount) || 0;

        if (!map[catName]) {
          map[catName] = { name: catName, value: 0, color: catColor };
        }
        map[catName].value += amt;
      }

      return Object.values(map).sort((a, b) => b.value - a.value);
    }

    // Fallback: if data was raw transaction array passed directly
    if (Array.isArray(data) && data[0]?.type) {
      const expenses = data.filter((t) => t.type === "EXPENSE");
      const map: Record<string, { name: string; value: number; color: string }> = {};

      for (const t of expenses) {
        const catName = t.category?.name || "Uncategorized";
        const catColor = t.category?.color || PALETTE[Object.keys(map).length % PALETTE.length];
        const amt = Number(t.amount) || 0;

        if (!map[catName]) {
          map[catName] = { name: catName, value: 0, color: catColor };
        }
        map[catName].value += amt;
      }

      return Object.values(map).sort((a, b) => b.value - a.value);
    }

    return [];
  }, [transactions, data]);

  const totalCategoryExpense = useMemo(() => {
    return categoryData.reduce((sum, c) => sum + c.value, 0);
  }, [categoryData]);

  // Budget comparison data
  const budgetHealth = useMemo(() => {
    return budgets.map((b) => {
      const target = Number(b.amount) || 0;
      const spent = Number(b.spent) || 0;
      const percent = target > 0 ? Math.round((spent / target) * 100) : 0;
      const remaining = target - spent;

      return {
        id: b.id,
        name: b.category?.name || "Category",
        color: b.category?.color || "#3B82F6",
        period: b.period || "MONTHLY",
        target,
        spent,
        percent,
        remaining,
        isOver: spent > target,
        isWarning: percent >= 80 && percent <= 100,
      };
    }).sort((a, b) => b.percent - a.percent);
  }, [budgets]);

  // Key performance indicators
  const currentIncome = stats?.current?.income ?? (timelineData[timelineData.length - 1]?.income || 0);
  const currentExpense = stats?.current?.expense ?? (timelineData[timelineData.length - 1]?.expense || 0);
  const currentBalance = currentIncome - currentExpense;

  const savingsRate =
    currentIncome > 0
      ? Math.round(((currentIncome - currentExpense) / currentIncome) * 100)
      : 0;

  const dayOfMonth = new Date().getDate();
  const dailyBurn = dayOfMonth > 0 ? Math.round(currentExpense / dayOfMonth) : 0;

  return (
    <div className="space-y-4">
      {/* Analytics Card Header & Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-3.5">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <span>Cash Flow & Analytics</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold border border-primary/20">
              Interactive
            </span>
          </h2>
          <p className="text-xs text-muted-foreground">
            {view === "CASH_FLOW" && "Income vs Expenses trajectory over monthly cycles"}
            {view === "CATEGORIES" && "Expenditure distribution and spending share by category"}
            {view === "BUDGETS" && "Monthly budget limits and real-time consumption performance"}
          </p>
        </div>

        {/* View Switcher Tabs (Galley Style) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-secondary/80 border border-rule gap-1">
            <button
              type="button"
              onClick={() => setView("CASH_FLOW")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                view === "CASH_FLOW"
                  ? "bg-card text-foreground shadow-xs border border-rule"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Activity className="size-3 text-primary" />
              <span>Cash Flow</span>
            </button>

            <button
              type="button"
              onClick={() => setView("CATEGORIES")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                view === "CATEGORIES"
                  ? "bg-card text-foreground shadow-xs border border-rule"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <PieIcon className="size-3 text-indigo-500" />
              <span>Categories</span>
            </button>

            <button
              type="button"
              onClick={() => setView("BUDGETS")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                view === "BUDGETS"
                  ? "bg-card text-foreground shadow-xs border border-rule"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Target className="size-3 text-amber-500" />
              <span>Budgets</span>
              {budgetHealth.length > 0 && (
                <span className="text-[10px] px-1.5 rounded-full bg-muted font-bold">
                  {budgetHealth.length}
                </span>
              )}
            </button>
          </div>

          {/* Time range buttons (For Cash Flow view) */}
          {view === "CASH_FLOW" && (
            <div className="inline-flex p-1 rounded-xl bg-secondary/60 border border-rule text-xs font-semibold">
              {(["3M", "6M", "12M", "ALL"] as TimeRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setTimeRange(r)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg transition-all cursor-pointer",
                    timeRange === r
                      ? "bg-card text-foreground shadow-xs border border-rule font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
        <div className="p-2.5 rounded-xl border border-rule bg-card/60 space-y-0.5">
          <span className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
            Savings Rate
            <Sparkles className="size-3 text-primary" />
          </span>
          <div className="flex items-center gap-1.5">
            <b
              className={cn(
                "text-base font-extrabold tabular-nums",
                savingsRate >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"
              )}
            >
              {savingsRate >= 0 ? `+${savingsRate}%` : `${savingsRate}%`}
            </b>
            {savingsRate >= 0 ? (
              <ArrowUpRight className="size-3.5 text-emerald-500" />
            ) : (
              <ArrowDownRight className="size-3.5 text-rose-500" />
            )}
          </div>
          <p className="text-[10px] text-muted-foreground truncate">Of monthly inflow</p>
        </div>

        <div className="p-2.5 rounded-xl border border-rule bg-card/60 space-y-0.5">
          <span className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
            Daily Burn Rate
            <Activity className="size-3 text-amber-500" />
          </span>
          <b className="text-base font-extrabold tabular-nums text-foreground">
            {formatMoney(dailyBurn, undefined, { cents: false })}
            <span className="text-xs font-normal text-muted-foreground">/day</span>
          </b>
          <p className="text-[10px] text-muted-foreground truncate">Current month average</p>
        </div>

        <div className="p-2.5 rounded-xl border border-rule bg-card/60 space-y-0.5">
          <span className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
            Top Category
            <PieIcon className="size-3 text-indigo-500" />
          </span>
          <b className="text-base font-extrabold text-foreground truncate block">
            {categoryData[0]?.name || "None yet"}
          </b>
          <p className="text-[10px] text-muted-foreground truncate">
            {categoryData[0]
              ? `${formatMoney(categoryData[0].value, undefined, { cents: false })} spent`
              : "No expenses"}
          </p>
        </div>

        <div className="p-2.5 rounded-xl border border-rule bg-card/60 space-y-0.5">
          <span className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
            Net Cash Flow
            <Wallet className="size-3 text-emerald-500" />
          </span>
          <b
            className={cn(
              "text-base font-extrabold tabular-nums truncate block",
              currentBalance >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"
            )}
          >
            {currentBalance >= 0 ? "+" : ""}
            {formatMoney(currentBalance, undefined, { cents: false })}
          </b>
          <p className="text-[10px] text-muted-foreground truncate">Balance this cycle</p>
        </div>
      </div>

      {/* Main View Area */}
      {view === "CASH_FLOW" && (
        <div className="space-y-2">
          {timelineData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center space-y-2 border border-dashed border-rule rounded-xl">
              <TrendingDown className="size-8 text-muted-foreground/40" />
              <p className="text-xs font-semibold text-muted-foreground">No financial history recorded yet.</p>
              <p className="text-[11px] text-muted-foreground/80 max-w-xs">
                Record your income and expenses to visualize your monthly cash flow waves.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
                  <XAxis
                    dataKey="name"
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatMoney(v, undefined, { cents: false })}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload;
                        return (
                          <div className="bg-popover border border-border text-popover-foreground text-xs p-3 rounded-xl shadow-md space-y-1.5 min-w-[170px]">
                            <p className="font-bold text-foreground border-b border-border/60 pb-1">
                              {item.fullMonth}
                            </p>
                            <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                              <span>Income:</span>
                              <b className="tabular-nums font-semibold">+{formatMoney(item.income)}</b>
                            </div>
                            <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
                              <span>Expense:</span>
                              <b className="tabular-nums font-semibold">-{formatMoney(item.expense)}</b>
                            </div>
                            <div className="flex justify-between items-center pt-1 border-t border-border/60 font-bold">
                              <span>Net:</span>
                              <span
                                className={cn(
                                  "tabular-nums",
                                  item.balance >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"
                                )}
                              >
                                {item.balance >= 0 ? "+" : ""}
                                {formatMoney(item.balance)}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#incomeGradient)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expense"
                    stroke="#F43F5E"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#expenseGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Chart Legend */}
          <div className="flex items-center justify-center gap-6 pt-1 text-xs font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-emerald-500" />
              <span>Income</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-rose-500" />
              <span>Expense</span>
            </span>
          </div>
        </div>
      )}

      {/* Category Breakdown View */}
      {view === "CATEGORIES" && (
        <div className="space-y-4 pt-1">
          {categoryData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center space-y-2 border border-dashed border-rule rounded-xl">
              <PieIcon className="size-8 text-muted-foreground/40" />
              <p className="text-xs font-semibold text-muted-foreground">No category expenses recorded.</p>
              <p className="text-[11px] text-muted-foreground/80 max-w-xs">
                As you log expense transactions, your category spending share will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-12 items-center">
              {/* Category Donut Pie Chart */}
              <div className="md:col-span-5 h-56 flex items-center justify-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const item = payload[0].payload;
                          const pct =
                            totalCategoryExpense > 0
                              ? Math.round((item.value / totalCategoryExpense) * 100)
                              : 0;
                          return (
                            <div className="bg-popover border border-border text-popover-foreground text-xs p-2.5 rounded-lg shadow-md space-y-1">
                              <span className="font-bold flex items-center gap-1.5">
                                <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
                                {item.name}
                              </span>
                              <p className="tabular-nums font-semibold">
                                {formatMoney(item.value)} ({pct}%)
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center total badge */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Total
                  </span>
                  <b className="text-sm font-extrabold text-foreground tabular-nums">
                    {formatMoney(totalCategoryExpense, undefined, { cents: false })}
                  </b>
                </div>
              </div>

              {/* Category Ranking Progress Bars */}
              <div className="md:col-span-7 space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {categoryData.map((cat) => {
                  const pct =
                    totalCategoryExpense > 0
                      ? Math.round((cat.value / totalCategoryExpense) * 100)
                      : 0;
                  return (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5 truncate">
                          <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          <span className="truncate">{cat.name}</span>
                        </span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-[11px] text-muted-foreground font-semibold">
                            {pct}%
                          </span>
                          <b className="font-bold text-foreground">
                            {formatMoney(cat.value)}
                          </b>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Budget Performance View */}
      {view === "BUDGETS" && (
        <div className="space-y-3 pt-1">
          {budgetHealth.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center space-y-2 border border-dashed border-rule rounded-xl">
              <Target className="size-8 text-muted-foreground/40" />
              <p className="text-xs font-semibold text-muted-foreground">No active budgets set up.</p>
              <p className="text-[11px] text-muted-foreground/80 max-w-xs">
                Set category budgets in the "New Budget" modal above to track and limit your monthly burn.
              </p>
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1">
              {budgetHealth.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl border border-rule bg-card/60 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 truncate">
                      <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                      <span className="truncate">{b.name}</span>
                    </span>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-1.5 py-0.5 rounded-full border",
                        b.isOver
                          ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                          : b.isWarning
                          ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                          : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                      )}
                    >
                      {b.isOver ? "Exceeded" : `${b.percent}% Spent`}
                    </span>
                  </div>

                  <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        b.isOver
                          ? "bg-rose-500"
                          : b.isWarning
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                      )}
                      style={{ width: `${Math.min(100, b.percent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                    <span>
                      Spent: <b className="text-foreground">{formatMoney(b.spent)}</b>
                    </span>
                    <span>
                      Limit: <b className="text-foreground">{formatMoney(b.target)}</b>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
