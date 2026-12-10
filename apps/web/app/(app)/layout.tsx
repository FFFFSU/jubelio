import { AppSidebar } from '@/components/app-sidebar';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';

// The signed-in shell. /login sits outside this group, so it renders without the sidebar.
export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      {/* min-w-0: as a flex item it would otherwise grow to a wide table's width, pushing
          the page (and the table's pagination) past the viewport instead of scrolling the table. */}
      <SidebarInset className="min-w-0">
        {/* Sticky on mobile; the page header sticks right below it (top-14). */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-4 md:hidden">
          <SidebarTrigger />
          <span className="font-semibold">Inventory</span>
        </header>
        <div className="mx-auto w-full max-w-7xl px-4 pb-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
