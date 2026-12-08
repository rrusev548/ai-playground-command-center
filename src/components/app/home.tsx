import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDelta, formatEUR } from "@/lib/domain/metrics";
import { getActivity, getDashboard, getRecommendations, dismissRecommendation, recommendationToTask } from "@/lib/server/ops.functions";
import { useApp } from "./app-context";
import { Button, Card, Empty, PageTitle, Skeleton, control } from "./ui";
import { toast } from "sonner";

const RANGES = [
  ["today", "Днес", "Today"],
  ["yesterday", "Вчера", "Yesterday"],
  ["7d", "7 дни", "7 days"],
  ["30d", "30 дни", "30 days"],
  ["90d", "90 дни", "90 days"],
  ["custom", "Период", "Custom"],
] as const;

const KPI_LABEL: Record<string, [string, string]> = {
  revenue: ["Приходи", "Revenue"],
  revenueMonth: ["Приходи този месец", "Revenue this month"],
  visitors: ["Посетители", "Visitors"],
  active: ["Активни сесии", "Active sessions"],
  registrations: ["Регистрации", "Registrations"],
  purchases: ["Покупки", "Purchases"],
  leads: ["Потенциални клиенти", "Leads"],
  conversion: ["Конверсия", "Conversion"],
  followers: ["Последователи", "Followers"],
  views: ["Гледания", "Views"],
  messages: ["Нови съобщения", "New messages"],
  tasks: ["Задачи", "Open tasks"],
};

const CONF: Record<string, [string, string]> = {
  high: ["достоверност висока", "confidence high"],
  medium: ["достоверност средна", "confidence medium"],
  low: ["достоверност ниска", "confidence low"],
};

function show(value: number | null, unit: string, locale: "bg" | "en") {
  if (value == null) return null;
  if (unit === "eur") return formatEUR(value, locale);
  if (unit === "ratio") return `${Math.round(value * 100)}%`;
  return new Intl.NumberFormat(locale === "bg" ? "bg-BG" : "en-GB").format(value);
}

export function HomePage() {
  const { data, locale, tr } = useApp();
  const projectId = data.activeProjectId!;
  const [range, setRange] = useState("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const dash = useQuery({
    queryKey: ["dashboard", projectId, range, from, to],
    queryFn: () => getDashboard({ data: { projectId, range, from: from || null, to: to || null } }),
  });
  const activity = useQuery({
    queryKey: ["activity", projectId],
    queryFn: () => getActivity({ data: { projectId } }),
    refetchInterval: 30_000,
  });
  const recs = useQuery({
    queryKey: ["recs", projectId],
    queryFn: () => getRecommendations({ data: { projectId } }),
  });

  return (
    <div className="space-y-4">
      <PageTitle
        title={tr("Команден център", "Command center")}
        hint={tr("Сравнение с предходния равностоен период.", "Compared with the previous matching period.")}
      />
      <div className="space-y-2">
        <select className={control} value={range} onChange={(e) => setRange(e.target.value)}>
          {RANGES.map(([key, bg, en]) => (
            <option key={key} value={key}>
              {tr(bg, en)}
            </option>
          ))}
        </select>
        {range === "custom" ? (
          <div className="grid grid-cols-2 gap-2">
            <input className={control} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <input className={control} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        ) : (
          <p className="text-xs text-muted">{tr("Валута EUR · Europe/Sofia", "Currency EUR · Europe/Sofia")}</p>
        )}
      </div>
      {dash.isPending ? <Skeleton /> : null}
      {dash.isError ? <Empty title={tr("Грешка", "Error")} body={dash.error instanceof Error ? dash.error.message : ""} /> : null}
      {dash.data ? (
        <>
          {dash.data.truncated ? (
            <p className="text-sm text-warn">{tr("Периодът е съкратен до 8000 събития.", "Period truncated at 8000 events.")}</p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            {dash.data.kpis.map((kpi) => {
              const label = KPI_LABEL[kpi.key] ?? [kpi.key, kpi.key];
              const text = show(kpi.value, kpi.unit, locale);
              const delta = formatDelta(kpi.value, kpi.previous);
              return (
                <Card key={kpi.key}>
                  <p className="text-xs text-muted">{tr(label[0], label[1])}</p>
                  <p className="mt-1 font-mono text-lg font-medium tabular-nums">
                    {text ?? tr("Няма налични данни", "No data")}
                  </p>
                  {delta ? <p className={delta.startsWith("-") ? "text-xs text-danger" : "text-xs text-ok"}>{delta}</p> : null}
                  <p className="mt-2 text-xs text-muted">
                    {kpi.source}
                    {kpi.confidence && kpi.confidence !== "none"
                      ? ` · ${tr(CONF[kpi.confidence]?.[0] ?? kpi.confidence, CONF[kpi.confidence]?.[1] ?? kpi.confidence)}`
                      : ""}
                    {"syncedAt" in kpi && kpi.syncedAt ? ` · ${new Date(String(kpi.syncedAt)).toLocaleString(locale === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}` : ""}
                  </p>
                </Card>
              );
            })}
          </div>
          <Card>
            <p className="mb-2 text-sm font-medium">{tr("Приходи и посещения", "Revenue and visits")}</p>
            {dash.data.chart.length === 0 ? (
              <Empty title={tr("Няма налични данни", "No data")} body={tr("Графиката се появява след реални събития или плащания.", "The chart appears after real events or payments.")} />
            ) : (
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dash.data.chart}>
                    <XAxis dataKey="day" tick={{ fill: "var(--color-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip
                      contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12 }}
                    />
                    <Area type="monotone" dataKey="visitors" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.15} />
                    <Area type="monotone" dataKey="revenue" stroke="var(--color-accent)" fill="var(--color-accent)" fillOpacity={0.12} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-2 text-xs text-muted">
              {tr("Синьо: посетители. Виолетово: приход в EUR.", "Blue: visitors. Violet: revenue in EUR.")}
            </p>
          </Card>
        </>
      ) : null}
      <Recs projectId={projectId} items={recs.data} pending={recs.isPending} />
      <Card>
        <p className="text-sm font-medium">{tr("Поток", "Activity")}</p>
        <p className="mb-2 text-xs text-muted">
          {tr(
            "Обновява се на 30 секунди. Социални метрики не са моментални събития.",
            "Refreshes every 30 seconds. Social metrics are not live events.",
          )}
        </p>
        {activity.isPending ? <Skeleton /> : null}
        {activity.data && activity.data.items.length === 0 ? (
          <Empty title={tr("Няма налични данни", "No data")} body={tr("Събитията се появяват от CRM, сайта и синхронизации.", "Events appear from the CRM, the site, and syncs.")} />
        ) : null}
        <ul className="space-y-2">
          {activity.data?.items.map((item) => (
            <li key={item.id} className="border-t border-border pt-2 first:border-0 first:pt-0">
              <p className="text-sm">{item.title}</p>
              <p className="text-xs text-muted">
                {item.sourceKind} · {item.createdAt ? new Date(item.createdAt).toLocaleString(locale === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" }) : ""}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Recs({
  projectId,
  items,
  pending,
}: {
  projectId: string;
  items: { id: string; title: string; body: string; source: string; priority: string }[] | undefined;
  pending: boolean;
}) {
  const { tr } = useApp();
  const client = useQueryClient();
  if (pending) return <Skeleton />;
  if (!items || items.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{tr("Препоръки по правила", "Rule-based recommendations")}</p>
      {items.map((item) => (
        <Card key={item.id}>
          <p className="text-xs uppercase tracking-wide text-accent">{item.priority}</p>
          <p className="font-medium">{item.title}</p>
          <p className="text-sm text-muted">{item.body}</p>
          <p className="mt-1 text-xs text-muted">{item.source}</p>
          <div className="mt-2 flex gap-2">
            <Button
              onClick={() =>
                recommendationToTask({ data: { projectId, id: item.id } })
                  .then(() => {
                    toast.success(tr("Задачата е създадена", "Task created"));
                    void client.invalidateQueries({ queryKey: ["recs"] });
                    void client.invalidateQueries({ queryKey: ["dashboard"] });
                    void client.invalidateQueries({ queryKey: ["activity"] });
                    void client.invalidateQueries({ queryKey: ["tasks"] });
                  })
                  .catch((err: Error) => toast.error(err.message))
              }
            >
              {tr("Задача", "Task")}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                dismissRecommendation({ data: { projectId, id: item.id } }).then(() =>
                  client.invalidateQueries({ queryKey: ["recs"] }),
                )
              }
            >
              {tr("Отхвърли", "Dismiss")}
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
