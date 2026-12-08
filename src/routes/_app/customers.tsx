import { createFileRoute } from "@tanstack/react-router";
import { BusinessPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/customers")({
  component: BusinessPage,
});
