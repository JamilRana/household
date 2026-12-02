import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getActiveGroupId } from "@/lib/actions/user";
import { GrocerySidebar } from "@/components/groceries/grocery-sidebar";
import { getGroceryLists } from "@/lib/actions/groceries";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Menu } from "lucide-react";

export default async function GroceriesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const groupId = await getActiveGroupId(session.user.id);
  const lists = await getGroceryLists(groupId);

  return (
    <div className="flex h-full min-h-[calc(100vh-56px)]">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">
        <GrocerySidebar lists={lists} />
      </aside>

      {/* Main Workspace Area (takes available screen width) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Sub-Header & Sidebar Drawer */}
        <div className="lg:hidden px-4 py-3 flex items-center justify-between border-b border-border bg-card">
          <div className="flex items-center gap-2">
            <ShoppingCart className="size-4 text-primary" />
            <h1 className="font-semibold text-sm">Groceries</h1>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="size-8" aria-label="Open grocery navigation">
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72 border-r border-border">
              <SheetTitle className="sr-only">Grocery Navigation</SheetTitle>
              <GrocerySidebar lists={lists} isMobile />
            </SheetContent>
          </Sheet>
        </div>

        {/* Content Container */}
        <div className="flex-1 w-full p-4 sm:p-6 lg:p-8 space-y-6">
          {children}
        </div>
      </div>
    </div>
  );
}
