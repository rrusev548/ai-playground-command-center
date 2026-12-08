import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/app/shell";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});
