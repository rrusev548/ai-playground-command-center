import { createFileRoute } from "@tanstack/react-router";
import { BusinessPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/business")({
  component: BusinessPage,
});
