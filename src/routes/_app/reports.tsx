import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/app/system";

export const Route = createFileRoute("/_app/reports")({
  component: ReportsPage,
});
