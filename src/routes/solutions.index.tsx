import { createFileRoute, redirect } from "@tanstack/react-router";

// /solutions has no page of its own; only the four /solutions/<name> pages exist.
export const Route = createFileRoute("/solutions/")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true, statusCode: 301 });
  },
});
