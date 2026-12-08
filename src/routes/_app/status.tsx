import { createFileRoute } from "@tanstack/react-router";
import { StatusPage } from "@/components/app/system";

export const Route = createFileRoute("/_app/status")({
  component: StatusPage,
});
