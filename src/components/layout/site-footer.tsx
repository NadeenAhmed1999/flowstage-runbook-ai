import { Link } from "@tanstack/react-router";
import { useAuthState, useCurrentPath } from "@/components/app-shell/account-menu";

export function SiteFooter() {
  const { userId } = useAuthState();
  const nextPath = useCurrentPath();
  const link = "inline-flex min-h-11 items-center px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground";
  return (
    <footer className="no-print border-t border-border bg-surface py-12">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-6 md:flex-row">
        <span className="font-mono text-xs font-bold uppercase tracking-tighter text-navy">
          FlowStage Ops
        </span>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-2">
          <Link to="/demo" className={link}>Sample event</Link>
          <Link to="/pricing" className={link}>Pricing</Link>
          <Link to="/resources" className={link}>Resources</Link>
          {!userId && <Link to="/auth" search={{ next: nextPath }} className={link}>Sign in</Link>}
        </nav>
        <p className="text-[11px] text-muted-foreground">© 2026 FlowStage</p>
      </div>
    </footer>
  );
}
