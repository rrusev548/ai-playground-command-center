import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/content")({
  component: ContentPage,
});
