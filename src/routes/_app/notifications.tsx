import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/app/system";

export const Route = createFileRoute("/_app/notifications")({
  component: NotificationsPage,
});
