import { createFileRoute } from "@tanstack/react-router";
import { SocialPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/social")({
  component: SocialPage,
});
