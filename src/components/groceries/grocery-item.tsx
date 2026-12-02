"use client";

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, Trash2, Pencil, Plus, Check, X, Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ItemStatus } from "@prisma/client";
import { updateItemStatus, deleteGroceryItem } from "@/lib/actions/groceries";
import { formatMoney, getCurrencySymbol } from "@/lib/format";
import { format } from "date-fns";

interface GroceryItemProps {
  item: any;
  onPriceChange?: (itemId: string, newPrice: number) => void;
  onStatusChange?: (itemId: string, newStatus: string, actualPrice?: number) => void;
  onDelete?: (itemId: string) => void;
}

export function GroceryItemCard({ item, onPriceChange, onStatusChange, onDelete }: GroceryItemProps) {
  const [override, setOverride] = useState<boolean | null>(null);
  const [removed, setRemoved] = useState(false);
  const [currentPrice, setCurrentPrice] = useState<number | null>(
    item.actualPrice ? Number(item.actualPrice) : null
  );
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState(
    item.actualPrice ? String(Number(item.actualPrice)) : ""
  );
  const [isSavingPrice, setIsSavingPrice] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isPurchased = override ?? item.status === "PURCHASED";

  useEffect(() => {
    if (isEditingPrice) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditingPrice]);

  // Keep price in sync if parent updates item
  useEffect(() => {
    if (item.actualPrice) {
      setCurrentPrice(Number(item.actualPrice));
    }
  }, [item.actualPrice]);

  const setPurchased = async (purchased: boolean, price?: number) => {
    setOverride(purchased);
    try {
      await updateItemStatus(
        item.id,
        purchased ? "PURCHASED" : "PENDING",
        purchased ? (price ?? currentPrice ?? undefined) : undefined
      );
      onStatusChange?.(
        item.id,
        purchased ? "PURCHASED" : "PENDING",
        purchased ? (price ?? currentPrice ?? undefined) : undefined
      );
    } catch (err) {
      setOverride(null);
      toast.error(err instanceof Error ? err.message : "Could not update the item");
      return false;
    }
    setOverride(null);
    return true;
  };

  const handleToggle = async () => {
    const next = !isPurchased;
    const ok = await setPurchased(next);
    if (ok && next) {
      if (!currentPrice) {
        toast(`Bought ${item.name}`, {
          action: {
            label: "Add Price",
            onClick: () => {
              setIsEditingPrice(true);
            },
          },
        });
      } else {
        toast(`Bought ${item.name}`, {
          action: {
            label: "Undo",
            onClick: () => setPurchased(false),
          },
        });
      }
    }
  };

  const handleSavePrice = async () => {
    const num = parseFloat(priceInput);
    if (isNaN(num) || num < 0) {
      toast.error("Please enter a valid price");
      return;
    }
    setIsSavingPrice(true);
    try {
      await updateItemStatus(item.id, "PURCHASED", num);
      setOverride(true);
      setCurrentPrice(num);
      setIsEditingPrice(false);
      onPriceChange?.(item.id, num);
      onStatusChange?.(item.id, "PURCHASED", num);
      toast.success(`Saved price for ${item.name}: ${formatMoney(num)}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save price");
    } finally {
      setIsSavingPrice(false);
    }
  };

  const handleDelete = async () => {
    setRemoved(true);
    try {
      await deleteGroceryItem(item.id);
      onDelete?.(item.id);
      toast.success(`Removed ${item.name}`);
    } catch (err) {
      setRemoved(false);
      toast.error(err instanceof Error ? err.message : "Could not remove the item");
    }
  };

  if (removed) return null;

  return (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-xl transition-all border group relative",
        isPurchased
          ? "bg-slate-50/80 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800"
          : "bg-card border-border shadow-xs hover:shadow-sm"
      )}
    >
      {/* Bought Checkmark Toggle */}
      <button
        onClick={handleToggle}
        aria-label={isPurchased ? `Put ${item.name} back on the list` : `Mark ${item.name} as bought`}
        aria-pressed={isPurchased}
        className={cn(
          "shrink-0 transition-colors cursor-pointer",
          isPurchased ? "text-emerald-500 hover:text-emerald-600" : "text-muted-foreground/40 hover:text-emerald-600"
        )}
      >
        {isPurchased ? <CheckCircle2 className="size-6" /> : <Circle className="size-6" />}
      </button>

      {/* Main Item Information & Price */}
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={cn(
              "font-semibold text-sm truncate",
              isPurchased && "line-through text-muted-foreground"
            )}
          >
            {item.name}
          </span>

          <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-secondary text-secondary-foreground font-semibold">
            {Number(item.quantity)} {item.unit}
          </span>

          {item.category && (
            <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
              {item.category}
            </span>
          )}

          {/* Pending items: show estimated price if available */}
          {!isPurchased && item.estimatedPrice && (
            <span className="text-xs text-muted-foreground/80 font-medium">
              Est: {formatMoney(item.estimatedPrice)}
            </span>
          )}

          {/* Purchased items: show purchase date */}
          {isPurchased && (item.purchasedAt || item.updatedAt) && (
            <span className="text-[11px] text-muted-foreground font-medium">
              {(() => {
                const d = new Date(item.purchasedAt || item.updatedAt);
                return !isNaN(d.getTime()) ? `Bought ${format(d, "MMM d, yyyy")}` : "";
              })()}
            </span>
          )}
        </div>

        {/* Price Section for Purchased Items or Editing */}
        {isPurchased && (
          <div className="pt-0.5 flex items-center gap-2">
            {isEditingPrice ? (
              <div className="inline-flex items-center gap-1.5 bg-background border border-emerald-500/50 rounded-lg p-1 shadow-xs animate-in fade-in zoom-in-95 duration-150">
                <div className="relative flex items-center">
                  <span className="absolute left-2 text-xs font-bold text-muted-foreground pointer-events-none">
                    {getCurrencySymbol()}
                  </span>
                  <input
                    ref={inputRef}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSavePrice();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        setIsEditingPrice(false);
                      }
                    }}
                    className="h-7 w-24 pl-6 pr-2 rounded-md border border-input bg-background text-xs font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSavePrice}
                  disabled={isSavingPrice}
                  className="h-7 px-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  title="Save price"
                >
                  {isSavingPrice ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3.5" />}
                  <span className="text-[11px]">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPrice(false)}
                  disabled={isSavingPrice}
                  className="h-7 px-1.5 rounded-md hover:bg-muted text-muted-foreground text-xs cursor-pointer"
                  title="Cancel"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : currentPrice !== null && currentPrice > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setPriceInput(String(currentPrice));
                  setIsEditingPrice(true);
                }}
                className="text-xs px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 font-bold border border-emerald-300/60 dark:border-emerald-700/60 hover:bg-emerald-200/80 dark:hover:bg-emerald-800/60 transition-colors inline-flex items-center gap-1.5 cursor-pointer group/price"
                title="Click to edit purchase price"
              >
                <Tag className="size-3 text-emerald-600 dark:text-emerald-400" />
                <span>{formatMoney(currentPrice)}</span>
                <Pencil className="size-2.5 opacity-40 group-hover/price:opacity-100 transition-opacity" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPriceInput("");
                  setIsEditingPrice(true);
                }}
                className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add purchased price in BDT"
              >
                <Plus className="size-3" />
                <span>Add price ({getCurrencySymbol()})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        {isPurchased && !isEditingPrice && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-primary cursor-pointer"
            onClick={() => {
              setPriceInput(currentPrice ? String(currentPrice) : "");
              setIsEditingPrice(true);
            }}
            title={currentPrice ? "Edit price" : "Add price"}
            aria-label="Edit price"
          >
            <Pencil className="size-3.5" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive cursor-pointer"
          onClick={handleDelete}
          aria-label={`Remove ${item.name}`}
          title="Remove item"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
