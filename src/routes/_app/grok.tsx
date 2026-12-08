import { createFileRoute } from "@tanstack/react-router";
import { GrokPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/grok")({
  component: GrokPage,
});
