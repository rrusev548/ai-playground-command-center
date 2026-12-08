import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/app/home";

export const Route = createFileRoute("/_app/")({
  component: HomePage,
});
