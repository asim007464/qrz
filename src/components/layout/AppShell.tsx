import { TopNav, BottomNav, SiteFooter } from "./Navigation";
import { cn } from "@/lib/utils";

type AppShellProps = {
  children: React.ReactNode;
  /** Full-bleed pages (home, map) manage their own width. */
  wide?: boolean;
};

export function AppShell({ children, wide = false }: AppShellProps) {
  return (
    <div className="app-bg flex flex-col min-h-screen min-h-[100dvh] w-full max-w-[100vw]">
      <TopNav />
      <main className="flex-1 min-w-0">
        <div
          className={cn(
            "mx-auto w-full",
            wide ? "max-w-6xl px-4 sm:px-6" : "max-w-5xl px-4 sm:px-6 py-6 md:py-10"
          )}
        >
          {children}
        </div>
      </main>
      <SiteFooter />
      <BottomNav />
    </div>
  );
}
