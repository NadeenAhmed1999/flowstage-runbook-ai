import { createFileRoute, notFound } from "@tanstack/react-router";
import { NotFoundPage } from "@/components/layout/not-found";

const DESCRIPTION = "This page does not exist or has been moved.";

// Catch-all for unknown addresses, so the 404 page has its own title and description.
export const Route = createFileRoute("/$")({
  head: () => ({
    meta: [
      { title: "Page not found · FlowStage" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Page not found · FlowStage" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: () => {
    throw notFound();
  },
  component: NotFoundPage,
  notFoundComponent: NotFoundPage,
});
