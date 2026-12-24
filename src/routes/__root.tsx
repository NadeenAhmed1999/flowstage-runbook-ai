import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { EventProvider } from "@/components/event-context";
import { SignOutReset } from "@/components/app-shell/signout-reset";
import { DraftGuard } from "@/components/app-shell/draft-guard";
import { NewEventGuard } from "@/components/app-shell/new-event";
import { Toaster } from "@/components/ui/sonner";
import { SiteNav } from "@/components/layout/site-nav";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { NotFoundPage } from "@/components/layout/not-found";

function ErrorComponent({ error, reset }: import("@tanstack/react-router").ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-navy px-4 py-2 text-sm font-medium text-navy-foreground transition-colors hover:bg-navy/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent/10"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FlowStage — AI Run-of-Show Generator for Events" },
      {
        name: "description",
        content:
          "FlowStage generates professional, timecoded run-of-show documents for conferences, summits, and panels.",
      },
      { property: "og:title", content: "FlowStage — AI Run-of-Show Generator" },
      {
        property: "og:description",
        content:
          "Operational clarity for high-stakes stage production. AI-generated run-of-show documents.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundPage,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isApp = pathname.startsWith("/app");
  // The private speaker page is a standalone page: no site menu, footer or draft banner.
  const isSpeakerPage = pathname.startsWith("/speaker/");
  const hasPhoneNav = isApp || ["/run-of-show"].includes(pathname);
  return (
    <QueryClientProvider client={queryClient}>
      <EventProvider>
        <SignOutReset />
        {!isSpeakerPage && <DraftGuard />}
        <NewEventGuard />
        <div className="flex min-h-screen flex-col bg-background">
          {!isApp && !isSpeakerPage && <SiteNav />}
          <main className={hasPhoneNav ? "flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" : "flex-1"}>
            <Outlet />
          </main>
          {!isApp && !isSpeakerPage && <SiteFooter />}
          {hasPhoneNav && <MobileNav />}
        </div>
        <Toaster />
      </EventProvider>
    </QueryClientProvider>
  );
}
