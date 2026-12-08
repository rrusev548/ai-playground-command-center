import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, rowsToObjects } from "./csv.ts";
import {
  confidenceForPayments,
  distinctSessions,
  formatDelta,
  paidCents,
} from "./metrics.ts";
import { detectRecommendations } from "./recommendations.ts";
import { resolveRange, sofiaDateString } from "./time.ts";

test("paid revenue ignores unpaid and unconfirmed-style failed rows", () => {
  const cents = paidCents([
    { day: "2026-12-01", amountCents: 1500, source: "webhook", status: "paid" },
    { day: "2026-12-01", amountCents: 900, source: "crm", status: "paid" },
    { day: "2026-12-01", amountCents: 4000, source: "webhook", status: "failed" },
  ]);
  assert.equal(cents, 2400);
  assert.equal(
    confidenceForPayments([
      { day: "2026-12-01", amountCents: 1500, source: "webhook", status: "paid" },
    ]),
    "high",
  );
  assert.equal(
    confidenceForPayments([
      { day: "2026-12-01", amountCents: 900, source: "crm", status: "paid" },
    ]),
    "medium",
  );
});

test("sessions and delta", () => {
  const n = distinctSessions([
    { name: "page_view", day: "a", sessionId: "s1", userRef: null, valueCents: null, confirmed: false },
    { name: "page_view", day: "a", sessionId: "s1", userRef: null, valueCents: null, confirmed: false },
    { name: "page_view", day: "a", sessionId: "s2", userRef: null, valueCents: null, confirmed: false },
    { name: "login_completed", day: "a", sessionId: "s3", userRef: null, valueCents: null, confirmed: false },
  ], "page_view");
  assert.equal(n, 2);
  assert.equal(formatDelta(80, 100), "-20%");
  assert.equal(formatDelta(10, 0), null);
  assert.equal(formatDelta(null, 5), null);
});

test("recommendations stay quiet without data", () => {
  const none = detectRecommendations({
    today: "2026-12-08",
    visits: null,
    prevVisits: null,
    revenueCents: null,
    prevRevenueCents: null,
    staleLeadIds: [],
    overdueTasks: [],
    brokenIntegrations: [],
    trackingSilent: false,
    hotPosts: [],
  });
  assert.equal(none.length, 0);
  const drop = detectRecommendations({
    today: "2026-12-08",
    visits: 40,
    prevVisits: 100,
    revenueCents: null,
    prevRevenueCents: null,
    staleLeadIds: [{ id: "l1", name: "Ana" }],
    overdueTasks: [],
    brokenIntegrations: [],
    trackingSilent: false,
    hotPosts: [],
  });
  assert.equal(drop.length, 2);
  assert.equal(drop[0].fingerprint, "visits_drop:2026-12-08");
});

test("csv and sofia range", () => {
  const rows = rowsToObjects(parseCsv('name,email\n"Ива, А",a@b.co\n'));
  assert.equal(rows[0].name, "Ива, А");
  assert.equal(rows[0].email, "a@b.co");
  const winter = new Date("2026-01-15T12:00:00Z");
  assert.equal(sofiaDateString(winter), "2026-01-15");
  const range = resolveRange("7d", null, null, winter);
  assert.equal(range.days.length, 7);
  assert.ok(range.start < range.end);
  assert.ok(range.prevEnd.getTime() === range.start.getTime());
});
