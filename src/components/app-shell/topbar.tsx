import { Plus } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { SaveControls } from "@/components/app-shell/save-controls";
import { startNewEvent } from "@/components/app-shell/new-event";
import { AccountMenu } from "./account-menu";

/** primary: the one filled action in the top bar. "none" when the page owns its own primary action. */
export function AppTopbar({ title, subtitle, breadcrumb, primary = "new-event" }: { title: string; subtitle?: string; breadcrumb?: string; primary?: "new-event" | "none" }) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-background px-3 py-2 sm:min-h-14 sm:px-6 lg:flex lg:justify-between">
      <div className="min-w-0">
        {breadcrumb && (
          <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
            {breadcrumb}
          </p>
        )}
        <h1 className="truncate text-base font-semibold tracking-tight text-navy">{title}</h1>
        {subtitle && <p className="hidden truncate text-xs text-muted-foreground md:block">{subtitle}</p>}
      </div>
      <div className="shrink-0 lg:order-last"><AccountMenu signedOutLink={false} /></div>
      <div className="col-span-2 flex shrink-0 items-center justify-end gap-2 lg:col-span-1 lg:ml-auto">
        <SaveControls />
        {primary === "new-event" && <Link
          to="/app/new" search={{ new: true }} onClick={startNewEvent}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground shadow-sm transition-all hover:bg-accent/90 hover:shadow-md hover:-translate-y-px active:translate-y-0"
        >
          <Plus className="h-3.5 w-3.5" /> New event
        </Link>}
      </div>
    </header>
  );
}
