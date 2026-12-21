"use client";

import { useState, useEffect, useMemo } from "react";
import { Pagination } from "@/components/ui/pagination";
import { Search, ShoppingBasket, Calendar, X, RotateCcw, Filter, CheckCircle2, ShoppingCart } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GroceryItemCard } from "./grocery-item";
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, subDays, startOfMonth, endOfMonth, isWithinInterval } from "date-fns";
import { formatMoney } from "@/lib/format";

interface GroceryListWithFiltersProps {
  initialItems: any[];
}

const getPurchaseMonthOptions = () => {
  const options: { label: string; value: string }[] = [];
  const currentDate = new Date();

  options.push({ label: "All Purchases", value: "ALL" });
  options.push({ label: "Today", value: "TODAY" });
  options.push({ label: "Yesterday", value: "YESTERDAY" });
  options.push({ label: "Last 7 Days", value: "THIS_WEEK" });
  options.push({ label: `This Month (${format(currentDate, "MMM yyyy")})`, value: "THIS_MONTH" });

  const lastMonthDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
  options.push({ label: `Last Month (${format(lastMonthDate, "MMM yyyy")})`, value: "LAST_MONTH" });

  // Generate previous 12 months
  for (let i = 2; i < 12; i++) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
    const label = format(d, "MMMM yyyy");
    const value = format(d, "yyyy-MM");
    options.push({ label, value });
  }

  options.push({ label: "Specific Date...", value: "CUSTOM_DATE" });
  return options;
};

export function GroceryListWithFilters({ initialItems }: GroceryListWithFiltersProps) {
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"PENDING" | "PURCHASED">("PENDING");
  const [dateFilter, setDateFilter] = useState<string>("ALL");
  const [customDate, setCustomDate] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, dateFilter, customDate, selectedCategory, items]);

  const monthOptions = useMemo(() => getPurchaseMonthOptions(), []);
  const dateOptionsMap = useMemo(() => {
    return Object.fromEntries(monthOptions.map((o) => [o.value, o.label]));
  }, [monthOptions]);

  // Sync state if items change or toggled
  const handleToggleState = (id: string, newStatus: string, actualPrice?: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            status: newStatus,
            actualPrice: actualPrice !== undefined ? actualPrice : item.actualPrice,
            purchasedAt: newStatus === "PURCHASED" ? (item.purchasedAt || new Date()) : null,
          };
        }
        return item;
      })
    );
  };

  const handleDeleteState = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  // Categories list based on items
  const categoriesList = useMemo(() => {
    return Array.from(new Set(items.map((i: any) => i.category || "Uncategorized"))).filter(Boolean) as string[];
  }, [items]);

  const pendingCount = useMemo(() => items.filter((i) => i.status === "PENDING").length, [items]);
  const purchasedCount = useMemo(() => items.filter((i) => i.status === "PURCHASED").length, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // 1. Status match
      if (item.status !== statusFilter) return false;

      // 2. Search match
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        const matchesName = (item.name || "").toLowerCase().includes(query);
        const matchesCategory = (item.category || "").toLowerCase().includes(query);
        if (!matchesName && !matchesCategory) return false;
      }

      // 3. Category match
      if (selectedCategory && (item.category || "Uncategorized") !== selectedCategory) {
        return false;
      }

      // 4. Date / Month match for PURCHASED items
      if (statusFilter === "PURCHASED") {
        if (dateFilter === "CUSTOM_DATE" && customDate) {
          const raw = item.purchasedAt || item.updatedAt || item.createdAt;
          if (!raw) return false;
          const pDate = new Date(raw);
          if (isNaN(pDate.getTime())) return false;
          const itemDateStr = format(pDate, "yyyy-MM-dd");
          if (itemDateStr !== customDate) return false;
        } else if (dateFilter !== "ALL" && dateFilter !== "CUSTOM_DATE") {
          const raw = item.purchasedAt || item.updatedAt || item.createdAt;
          if (!raw) return false;
          const pDate = new Date(raw);
          if (isNaN(pDate.getTime())) return false;

          const today = new Date();

          if (dateFilter === "TODAY") {
            if (!isToday(pDate)) return false;
          } else if (dateFilter === "YESTERDAY") {
            if (!isYesterday(pDate)) return false;
          } else if (dateFilter === "THIS_WEEK") {
            const weekAgo = subDays(today, 7);
            if (pDate < weekAgo) return false;
          } else if (dateFilter === "THIS_MONTH") {
            if (pDate.getFullYear() !== today.getFullYear() || pDate.getMonth() !== today.getMonth()) {
              return false;
            }
          } else if (dateFilter === "LAST_MONTH") {
            const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            if (pDate.getFullYear() !== lastMonth.getFullYear() || pDate.getMonth() !== lastMonth.getMonth()) {
              return false;
            }
          } else if (/^\d{4}-\d{2}$/.test(dateFilter)) {
            const [year, month] = dateFilter.split("-").map(Number);
            if (pDate.getFullYear() !== year || pDate.getMonth() + 1 !== month) {
              return false;
            }
          }
        }
      }

      return true;
    });
  }, [items, statusFilter, search, selectedCategory, dateFilter, customDate]);

  const totalSpentInView = useMemo(() => {
    return filteredItems.reduce((acc, curr) => acc + (Number(curr.actualPrice) || 0), 0);
  }, [filteredItems]);

  const hasActiveFilters = Boolean(
    search.trim() || selectedCategory || (statusFilter === "PURCHASED" && (dateFilter !== "ALL" || customDate))
  );

  const clearAllFilters = () => {
    setSearch("");
    setSelectedCategory(null);
    setDateFilter("ALL");
    setCustomDate("");
  };

  const totalPages = Math.ceil(filteredItems.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="space-y-6">
      {/* Top Segmented Navigation & Search Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-rule pb-4">
        {/* Status Mode Tabs (Galley Style) */}
        <div className="inline-flex p-1 rounded-xl bg-secondary/80 border border-rule gap-1 self-start">
          <button
            type="button"
            onClick={() => setStatusFilter("PENDING")}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
              statusFilter === "PENDING"
                ? "bg-card text-foreground shadow-xs border border-rule"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ShoppingCart className="size-3.5 text-primary" />
            <span>Shopping List</span>
            <span
              className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                statusFilter === "PENDING"
                  ? "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {pendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("PURCHASED")}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
              statusFilter === "PURCHASED"
                ? "bg-card text-foreground shadow-xs border border-rule"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Purchase History</span>
            <span
              className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-bold",
                statusFilter === "PURCHASED"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {purchasedCount}
            </span>
          </button>
        </div>

        {/* Search & Date/Month Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Search */}
          <div className="relative min-w-[200px] sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search items or categories..."
              className="pl-8.5 pr-8 h-9 text-xs font-medium rounded-lg bg-background border-rule"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Date & Month Filter (Active in Purchase History) */}
          {statusFilter === "PURCHASED" && (
            <div className="flex items-center gap-2">
              <div className="w-48 sm:w-56">
                <Select
                  items={dateOptionsMap}
                  value={dateFilter}
                  onValueChange={(val) => setDateFilter(val || "ALL")}
                >
                  <SelectTrigger className="h-9 text-xs rounded-lg border-rule font-medium">
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar className="size-3.5 text-primary shrink-0" />
                      <SelectValue placeholder="Filter by date...">
                        {(val) => dateOptionsMap[val] || val}
                      </SelectValue>
                    </div>
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {monthOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} label={opt.label} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Exact Date Picker if CUSTOM_DATE is selected */}
              {dateFilter === "CUSTOM_DATE" && (
                <div className="relative">
                  <Input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="h-9 text-xs font-mono rounded-lg border-rule bg-background w-36"
                    title="Pick specific date"
                  />
                </div>
              )}
            </div>
          )}

          {/* Reset Filters Button */}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5"
              title="Reset all filters"
            >
              <RotateCcw className="size-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Category Filter Pills (Galley Style) */}
      {categoriesList.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-semibold text-muted-foreground mr-1 flex items-center gap-1">
            <Filter className="size-3" /> Category:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer border",
              !selectedCategory
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary/60 hover:bg-secondary text-muted-foreground border-rule"
            )}
          >
            All
          </button>
          {categoriesList.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(selectedCategory === cat ? null : cat)}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer border",
                selectedCategory === cat
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/60 hover:bg-secondary text-muted-foreground border-rule"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Purchase History Active Filter Banner */}
      {statusFilter === "PURCHASED" && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/40 border border-rule text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">
              Showing {filteredItems.length} {filteredItems.length === 1 ? "purchase" : "purchases"}
            </span>
            {dateFilter !== "ALL" && (
              <span className="text-muted-foreground">
                ({monthOptions.find((m) => m.value === dateFilter)?.label || customDate})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-medium">Total Spent:</span>
            <b className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatMoney(totalSpentInView)}
            </b>
          </div>
        </div>
      )}

      {/* Items Grid List */}
      {paginatedItems.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {paginatedItems.map((item: any) => (
              <GroceryItemCard
                key={item.id}
                item={item}
                onPriceChange={(id, price) => handleToggleState(id, "PURCHASED", price)}
                onStatusChange={(id, newStatus, price) => handleToggleState(id, newStatus, price)}
                onDelete={handleDeleteState}
              />
            ))}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-rule text-xs text-muted-foreground">
              <span>
                Page {currentPage} of {totalPages} ({filteredItems.length} items total)
              </span>
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-16 border border-dashed border-rule rounded-2xl space-y-3 bg-card/40">
          <div className="bg-primary/10 text-primary w-12 h-12 rounded-full flex items-center justify-center mx-auto shadow-xs">
            <ShoppingBasket className="size-6" />
          </div>
          <div className="space-y-1">
            <p className="text-foreground text-sm font-semibold">
              {statusFilter === "PENDING"
                ? "No pending grocery items"
                : "No purchases found for this period"}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {statusFilter === "PENDING"
                ? hasActiveFilters
                  ? "Try clearing your search or category filter."
                  : "Add items using the quick add bar or the button above."
                : hasActiveFilters
                ? "Try selecting 'All Purchases' or a different date/month."
                : "Items you check off as bought will appear here in your purchase history."}
            </p>
          </div>
          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={clearAllFilters}
              className="h-8 text-xs gap-1.5"
            >
              <RotateCcw className="size-3" />
              <span>Clear Filters</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
