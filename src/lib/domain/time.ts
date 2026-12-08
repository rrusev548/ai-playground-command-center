import { TIMEZONE } from "./constants.ts";

export type DateRange = {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  days: string[];
  labelKey: string;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function sofiaDateString(date = new Date(), timeZone = TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function sofiaHour(date = new Date(), timeZone = TIMEZONE): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const h = parts.find((p) => p.type === "hour")?.value ?? "0";
  return Number(h === "24" ? "0" : h);
}

/** UTC instant of local midnight for a YYYY-MM-DD in the given zone. */
export function zonedStartUtc(dateISO: string, timeZone = TIMEZONE): Date {
  const utc = new Date(`${dateISO}T00:00:00Z`);
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(
    dtf.formatToParts(utc).map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === "24" ? 0 : Number(parts.hour);
  const asUTC = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    hour,
    Number(parts.minute),
    Number(parts.second),
  );
  return new Date(utc.getTime() - (asUTC - utc.getTime()));
}

export function addDays(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function eachDay(startISO: string, endISOExclusive: string): string[] {
  const days: string[] = [];
  let cursor = startISO;
  let guard = 0;
  while (cursor < endISOExclusive && guard < 400) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return days;
}

export function resolveRange(
  key: string,
  customFrom?: string | null,
  customTo?: string | null,
  now = new Date(),
): DateRange {
  const today = sofiaDateString(now);
  let startISO = today;
  let endISO = addDays(today, 1);
  if (key === "yesterday") {
    startISO = addDays(today, -1);
    endISO = today;
  } else if (key === "7d") {
    startISO = addDays(today, -6);
  } else if (key === "30d") {
    startISO = addDays(today, -29);
  } else if (key === "90d") {
    startISO = addDays(today, -89);
  } else if (key === "custom" && customFrom && customTo) {
    startISO = customFrom <= customTo ? customFrom : customTo;
    const last = customFrom <= customTo ? customTo : customFrom;
    endISO = addDays(last, 1);
    const span = eachDay(startISO, endISO);
    if (span.length > 366) {
      startISO = addDays(endISO, -366);
    }
  }
  const days = eachDay(startISO, endISO);
  const prevEndISO = startISO;
  const prevStartISO = addDays(startISO, -days.length);
  return {
    start: zonedStartUtc(startISO),
    end: zonedStartUtc(endISO),
    prevStart: zonedStartUtc(prevStartISO),
    prevEnd: zonedStartUtc(prevEndISO),
    days,
    labelKey: key,
  };
}

export function monthRange(now = new Date()): { start: Date; end: Date } {
  const today = sofiaDateString(now);
  const startISO = `${today.slice(0, 7)}-01`;
  const [y, m] = startISO.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
  return { start: zonedStartUtc(startISO), end: zonedStartUtc(next) };
}

export function dayKey(value: Date | string, timeZone = TIMEZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return sofiaDateString(date, timeZone);
}
