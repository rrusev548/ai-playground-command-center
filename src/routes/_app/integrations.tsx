import { createFileRoute } from "@tanstack/react-router";
import { IntegrationsPage } from "@/components/app/system";

export const Route = createFileRoute("/_app/integrations")({
  component: IntegrationsPage,
});
