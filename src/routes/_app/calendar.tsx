import { createFileRoute } from "@tanstack/react-router";
import { CalendarPage } from "@/components/app/work";

export const Route = createFileRoute("/_app/calendar")({
  component: CalendarPage,
});
