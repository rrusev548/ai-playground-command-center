import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/app/system";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});
