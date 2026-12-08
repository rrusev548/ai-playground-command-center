import { createFileRoute } from "@tanstack/react-router";
import { InboxPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/inbox")({
  component: InboxPage,
});
