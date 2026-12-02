"use client";

import { ShoppingCart, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AddGroceryListModal } from "./AddGroceryListModal";

interface GrocerySidebarProps {
  lists: any[];
  isMobile?: boolean;
}

export function GrocerySidebar({ lists, isMobile }: GrocerySidebarProps) {
  const pathname = usePathname();

  return (
    <div
      className={cn(
        "w-64 border-r border-border bg-card/50 flex flex-col p-4 space-y-6 shrink-0 transition-all text-sm",
        isMobile ? "h-full" : "h-[calc(100vh-56px)] sticky top-14"
      )}
    >
      <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        <span>My Lists</span>
        <AddGroceryListModal />
      </div>

      <nav className="space-y-1">
        <Link
          href="/groceries"
          className={cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-md font-medium transition-colors text-sm",
            pathname === "/groceries"
              ? "bg-primary text-primary-foreground font-semibold"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
          )}
        >
          <ShoppingCart className="size-4 shrink-0" />
          <span>All Items</span>
        </Link>

        {lists.map((list) => {
          const isActive = pathname === `/groceries/${list.id}`;
          return (
            <Link
              key={list.id}
              href={`/groceries/${list.id}`}
              className={cn(
                "flex items-center justify-between px-3 py-2 rounded-md font-medium transition-colors text-sm",
                isActive
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Store className="size-4 shrink-0" />
                <span className="truncate">{list.name}</span>
              </div>
              {list._count?.items > 0 && (
                <span
                  className={cn(
                    "text-xs px-1.5 py-0.5 rounded-full font-bold",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {list._count.items}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
