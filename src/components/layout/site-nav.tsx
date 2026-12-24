import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Menu } from "lucide-react";
import { AccountMenu, useAuthState, useCurrentPath } from "@/components/app-shell/account-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { startNewEvent } from "@/components/app-shell/new-event";

const SOLUTIONS = [
  { to: "/solutions/healthcare-conferences", label: "Healthcare Conferences" },
  { to: "/solutions/corporate-summits", label: "Corporate Summits" },
  { to: "/solutions/event-agencies", label: "Event Agencies" },
  { to: "/solutions/executive-forums", label: "Executive Forums" },
] as const;

export function SiteNav() {
  const [openSolutions, setOpenSolutions] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { userId } = useAuthState();
  const nextPath = useCurrentPath();
  const closeMenu = () => setMenuOpen(false);
  const menuLink = "flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-foreground hover:bg-surface";
  return (
    <nav className="no-print sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto grid h-14 max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 sm:flex sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-center gap-8">
          <Link to="/" className="truncate font-mono text-sm font-bold uppercase tracking-tighter text-foreground">
            FlowStage //
          </Link>
          <div className="hidden gap-6 text-sm font-medium text-muted-foreground md:flex">
            <Link to="/" className="hover:text-foreground transition-colors">Product</Link>
            <div
              className="relative"
              onMouseEnter={() => setOpenSolutions(true)}
              onMouseLeave={() => setOpenSolutions(false)}
            >
              <button
                type="button"
                className="hover:text-foreground transition-colors"
                onClick={() => setOpenSolutions((v) => !v)}
              >
                Solutions
              </button>
              {openSolutions && (
                <div className="absolute left-0 top-full pt-2">
                  <div className="min-w-[240px] rounded-lg border border-border bg-background p-2 shadow-lg">
                    {SOLUTIONS.map((s) => (
                      <Link
                        key={s.to}
                        to={s.to}
                        className="block rounded-md px-3 py-2 text-sm text-foreground hover:bg-surface"
                      >
                        {s.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <Link to="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <Link to="/resources" className="hover:text-foreground transition-colors">Resources</Link>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          {userId && (
            <Link to="/app" className="hidden min-h-11 items-center px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex">
              Dashboard
            </Link>
          )}
          {/* Signed out on phones, "Sign in" lives in the menu so the bar fits narrow screens. */}
          <div className={userId ? "" : "hidden md:block"}>
            <AccountMenu />
          </div>
          <Link
            to="/app/new" search={{ new: true }} onClick={startNewEvent}
            className="inline-flex min-h-11 items-center rounded-md bg-navy px-3.5 py-1.5 text-sm font-medium text-navy-foreground shadow-sm hover:bg-navy/90 transition-colors"
          >
            New event
          </Link>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="icon" aria-label="Menu" className="h-11 w-11 shrink-0 md:hidden">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 overflow-y-auto p-4 md:hidden">
              <SheetTitle className="px-3 font-mono text-sm font-bold uppercase tracking-tighter">Menu</SheetTitle>
              <SheetDescription className="sr-only">Site pages</SheetDescription>
              <div className="mt-3 flex flex-col gap-0.5" data-testid="site-menu">
                <Link to="/" className={menuLink} onClick={closeMenu}>Product</Link>
                <p className="px-3 pb-1 pt-3 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Solutions</p>
                {SOLUTIONS.map((s) => (
                  <Link key={s.to} to={s.to} className={menuLink} onClick={closeMenu}>{s.label}</Link>
                ))}
                <div className="my-2 border-t border-border" />
                <Link to="/pricing" className={menuLink} onClick={closeMenu}>Pricing</Link>
                <Link to="/resources" className={menuLink} onClick={closeMenu}>Resources</Link>
                <Link to="/demo" className={menuLink} onClick={closeMenu}>Sample event</Link>
                {!userId && (
                  <Link to="/auth" search={{ next: nextPath }} className={menuLink} onClick={closeMenu}>Sign in</Link>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
