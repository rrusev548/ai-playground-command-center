import { createFileRoute } from "@tanstack/react-router";
import { MorePage } from "@/components/app/system";

export const Route = createFileRoute("/_app/more")({
  component: MorePage,
});
