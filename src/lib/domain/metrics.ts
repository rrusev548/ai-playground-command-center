import type { EventName } from "./constants.ts";

export type TrackEvent = {
  name: string;
  day: string;
  sessionId: string | null;
  userRef: string | null;
  valueCents: number | null;
  confirmed: boolean;
};

export type PaymentRow = {
  day: string;
  amountCents: number;
  source: string;
  status: string;
};

export type Kpi = {
  key: string;
  value: number | null;
  unit: "eur" | "count" | "ratio";
  previous: number | null;
  source: string;
  confidence: "none" | "medium" | "high";
  freshness: "none" | "periodic" | "manual" | "snapshot";
};

export function distinctSessions(events: TrackEvent[], name?: EventName | string) {
  const set = new Set<string>();
  for (const e of events) {
    if (name && e.name !== name) continue;
    if (e.sessionId) set.add(e.sessionId);
  }
  return set.size;
}

export function countNamed(events: TrackEvent[], name: string) {
  return events.filter((e) => e.name === name).length;
}

export function paidCents(payments: PaymentRow[]) {
  return payments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amountCents, 0);
}

export function confidenceForPayments(payments: PaymentRow[]): Kpi["confidence"] {
  const paid = payments.filter((p) => p.status === "paid");
  if (paid.length === 0) return "none";
  return paid.every((p) => p.source === "webhook") ? "high" : "medium";
}

export function formatDelta(curr: number | null, prev: number | null): string | null {
  if (curr == null || prev == null) return null;
  if (prev === 0) return curr === 0 ? "0%" : null;
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  const rounded = Math.round(pct);
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

export function formatEUR(cents: number, locale: "bg" | "en") {
  return new Intl.NumberFormat(locale === "bg" ? "bg-BG" : "en-GB", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

export function seriesByDay(
  days: string[],
  events: TrackEvent[],
  payments: PaymentRow[],
) {
  return days.map((day) => ({
    day: day.slice(5),
    visitors: distinctSessions(
      events.filter((e) => e.day === day && e.name === "page_view"),
    ),
    revenue: paidCents(payments.filter((p) => p.day === day)) / 100,
  }));
}

export function hasAnyTracking(totalEver: number) {
  return totalEver > 0;
}
