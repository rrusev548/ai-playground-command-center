import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { NOTIF_KEYS, PLANNED_PROVIDERS } from "@/lib/domain/constants";
import { formatEUR } from "@/lib/domain/metrics";
import { UserButton } from "@/lib/auth/gates";
import {
  beginOAuth,
  disconnectIntegration,
  generateReport,
  getStatus,
  listIntegrations,
  listNotifications,
  listReports,
  markNotificationsRead,
  rotateIngestKey,
  selectFacebookPage,
  syncNow,
} from "@/lib/server/ops.functions";
import { createProject, updatePrefs } from "@/lib/server/workspace.functions";
import { useApp } from "./app-context";
import { Button, Card, Empty, Field, PageTitle, Skeleton, control } from "./ui";

const MORE = [
  ["/integrations", "Интеграции", "Integrations"],
  ["/customers", "Клиенти", "Customers"],
  ["/content", "Публикации", "Posts"],
  ["/calendar", "Календар", "Calendar"],
  ["/tasks", "Задачи", "Tasks"],
  ["/inbox", "Входящи", "Inbox"],
  ["/reports", "Отчети", "Reports"],
  ["/notifications", "Известия", "Notifications"],
  ["/settings", "Настройки", "Settings"],
  ["/status", "Системен статус", "System status"],
] as const;

export function MorePage() {
  const { tr, data } = useApp();
  const [name, setName] = useState("");
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Още", "More")} hint={tr("Роля", "Role") + `: ${data.role}`} />
      <div className="grid grid-cols-2 gap-2">
        {MORE.map(([to, bg, en]) => (
          <Link key={to} to={to} className="flex min-h-14 items-center rounded-2xl border border-border bg-surface px-3 text-sm font-medium">
            {tr(bg, en)}
          </Link>
        ))}
      </div>
      <Card className="space-y-2">
        <p className="text-sm font-medium">{tr("Нов проект", "New project")}</p>
        <p className="text-xs text-muted">{tr("Не се свързва автоматично с други бизнеси.", "It is not linked to other businesses automatically.")}</p>
        <input className={control} value={name} onChange={(e) => setName(e.target.value)} placeholder="KROIVA" />
        <Button
          variant="outline"
          onClick={() =>
            createProject({ data: { name } })
              .then(() => {
                setName("");
                toast.success(tr("Проектът е създаден", "Project created"));
                void client.invalidateQueries();
              })
              .catch((err: Error) => toast.error(err.message))
          }
        >
          {tr("Създай", "Create")}
        </Button>
      </Card>
    </div>
  );
}

const PROVIDER_COPY: Record<string, [string, string]> = {
  youtube: ["YouTube", "YouTube"],
  facebook: ["Facebook страница", "Facebook Page"],
  tiktok: ["TikTok", "TikTok"],
  website: ["Сайт AI Playground", "AI Playground website"],
  grok: ["Grok AI", "Grok AI"],
};

export function IntegrationsPage() {
  const { data, tr, locale } = useApp();
  const projectId = data.activeProjectId!;
  const canAdmin = data.role === "owner" || data.role === "admin";
  const q = useQuery({ queryKey: ["integrations", projectId], queryFn: () => listIntegrations({ data: { projectId } }) });
  const client = useQueryClient();
  const [monetary, setMonetary] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("result");
    if (!result) return;
    toast(result);
    window.history.replaceState({}, "", "/integrations");
    void client.invalidateQueries({ queryKey: ["integrations"] });
  }, [client]);

  function connect(provider: string) {
    beginOAuth({ data: { projectId, provider, monetary } })
      .then((res) => {
        if (!res.ok) {
          toast.error(codeText(res.code, tr));
          return;
        }
        window.location.assign(res.url);
      })
      .catch((err: Error) => toast.error(err.message));
  }

  return (
    <div className="space-y-3">
      <PageTitle
        title={tr("Интеграции", "Integrations")}
        hint={tr("Свързана е само след успешна проверка към официалното API.", "Connected only after a successful official API check.")}
      />
      {!q.data?.encryption ? (
        <Card>
          <p className="text-sm text-warn">
            {tr(
              "TOKEN_ENCRYPTION_KEY липсва. OAuth няма да запази токени.",
              "TOKEN_ENCRYPTION_KEY is missing. OAuth will not store tokens.",
            )}
          </p>
        </Card>
      ) : null}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={monetary} onChange={(e) => setMonetary(e.target.checked)} />
        {tr("Поискай YouTube приходи (отделен чувствителен scope)", "Request YouTube revenue (extra sensitive scope)")}
      </label>
      {q.isPending ? <Skeleton /> : null}
      {q.data?.items.map((item) => (
        <Card key={item.provider} className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-medium">{tr(PROVIDER_COPY[item.provider]?.[0] ?? item.provider, PROVIDER_COPY[item.provider]?.[1] ?? item.provider)}</p>
              <p className="text-xs text-muted">
                {item.provider === "grok"
                  ? tr(item.configured ? "ключът е наличен · няма извикване" : "няма ключ", item.configured ? "key present · no call made" : "no key")
                  : `${item.status} · ${item.health}`}
              </p>
            </div>
            <span className="text-xs text-muted">{item.configured ? tr("конфигурирана", "configured") : tr("липсват ключове", "keys missing")}</span>
          </div>
          <p className="text-sm">{item.accountLabel ?? tr("Няма акаунт", "No account")}</p>
          {item.scopes ? <p className="break-words text-xs text-muted">{item.scopes}</p> : null}
          <p className="text-xs text-muted">
            {tr("Последна синхронизация", "Last sync")}: {item.lastSyncAt ? new Date(item.lastSyncAt).toLocaleString(locale === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" }) : "—"}
          </p>
          <p className="text-xs text-muted">{tr("Следващо обновяване: ръчно", "Next refresh: manual")}</p>
          {item.lastError ? <p className="text-xs text-danger">{item.lastError}</p> : null}
          {item.provider === "facebook" && item.config && "pages" in item.config ? (
            <select
              className={control}
              value={String((item.config as { selectedPageId?: string | null }).selectedPageId ?? "")}
              onChange={(e) =>
                selectFacebookPage({ data: { projectId, pageId: e.target.value } })
                  .then((res) => {
                    if (!res.ok) toast.error(res.code);
                    else toast.success(tr("Страницата е проверена", "Page verified"));
                    void client.invalidateQueries({ queryKey: ["integrations"] });
                  })
                  .catch((err: Error) => toast.error(err.message))
              }
            >
              <option value="">{tr("Избери страница", "Choose a page")}</option>
              {(item.config as { pages: { id: string; name: string }[] }).pages.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {canAdmin && ["youtube", "facebook", "tiktok"].includes(item.provider) ? (
              <Button onClick={() => connect(item.provider)}>{tr("Свържи", "Connect")}</Button>
            ) : null}
            <Button variant="outline" onClick={() => syncNow({ data: { projectId, provider: item.provider } }).then((res) => {
              if (!res.ok) toast.error(codeText(res.code ?? "error", tr));
              else toast.success(res.detail || tr("Проверено", "Checked"));
              void client.invalidateQueries({ queryKey: ["integrations"] });
            })}>
              {tr("Синхронизирай", "Sync")}
            </Button>
            {canAdmin && (item.status === "connected" || item.status === "needs_page" || item.status === "error") ? (
              <Button variant="ghost" onClick={() => disconnectIntegration({ data: { projectId, provider: item.provider } }).then(() => client.invalidateQueries({ queryKey: ["integrations"] }))}>
                {tr("Прекъсни", "Disconnect")}
              </Button>
            ) : null}
          </div>
        </Card>
      ))}
      <Card className="space-y-2">
        <p className="font-medium">{tr("Код за сайта", "Website snippet")}</p>
        <p className="text-xs text-muted">{tr("Покупката се брои само след подписан webhook, не от браузъра.", "A purchase counts only after a signed webhook, not from the browser.")}</p>
        {canAdmin ? (
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-surface-2 p-3 text-xs">{snippet(data.ingestKey)}</pre>
        ) : (
          <p className="text-sm text-muted">{tr("Ключът се вижда само от собственик или администратор.", "Only an owner or admin can see the key.")}</p>
        )}
        {canAdmin ? (
        <Button
          variant="outline"
          onClick={() =>
            rotateIngestKey({ data: { projectId } })
              .then(() => {
                toast.success(tr("Ключът е сменен", "Key rotated"));
                void client.invalidateQueries();
              })
              .catch((err: Error) => toast.error(err.message))
          }
        >
          {tr("Нов ключ", "New key")}
        </Button>
        ) : null}
      </Card>
      <Card>
        <p className="mb-2 text-sm font-medium">{tr("Планирани", "Planned")}</p>
        <ul className="space-y-1 text-sm text-muted">
          {PLANNED_PROVIDERS.map((p) => (
            <li key={p}>{p} — {tr("не е активирана", "not activated")}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function snippet(key: string | null) {
  return `<script src="${typeof window !== "undefined" ? window.location.origin : ""}/sdk/aip.js"></script>
<script>
AIP.init({ key: "${key ?? "INGEST_KEY"}", consent: false, endpoint: "${typeof window !== "undefined" ? window.location.origin : ""}/api/ingest" });
// Call AIP.track only after a real consent choice.
</script>`;
}

function codeText(code: string, tr: (bg: string, en: string) => string) {
  const map: Record<string, [string, string]> = {
    not_configured: ["Липсват официални ключове за тази платформа.", "Official keys for this platform are missing."],
    encryption_missing: ["Липсва TOKEN_ENCRYPTION_KEY.", "TOKEN_ENCRYPTION_KEY is missing."],
    not_connected: ["Няма активна връзка.", "Nothing is connected."],
    no_page: ["Първо избери Facebook страница.", "Choose a Facebook page first."],
    no_ai_key: ["Липсва XAI_API_KEY.", "XAI_API_KEY is missing."],
  };
  const hit = map[code];
  return hit ? tr(hit[0], hit[1]) : code;
}

export function ReportsPage() {
  const { data, tr, locale } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["reports", projectId], queryFn: () => listReports({ data: { projectId } }) });
  const client = useQueryClient();
  function make(kind: "daily" | "weekly" | "monthly") {
    generateReport({ data: { projectId, kind } })
      .then(() => client.invalidateQueries({ queryKey: ["reports"] }))
      .catch((err: Error) => toast.error(err.message));
  }
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Отчети", "Reports")} hint={tr("Сутрешният отчет се създава при отваряне след 08:00.", "The morning report is created when you open this after 08:00.")} />
      <div className="flex flex-wrap gap-2 no-print">
        <Button onClick={() => make("daily")}>{tr("Днес", "Daily")}</Button>
        <Button variant="outline" onClick={() => make("weekly")}>{tr("Седмица", "Week")}</Button>
        <Button variant="outline" onClick={() => make("monthly")}>{tr("Месец", "Month")}</Button>
        <Button variant="ghost" onClick={() => window.print()}>{tr("Печат", "Print")}</Button>
      </div>
      {q.isPending ? <Skeleton /> : null}
      {q.data && q.data.length === 0 ? <Empty title={tr("Няма налични данни", "No data")} body={tr("Генерирай първия отчет.", "Generate the first report.")} /> : null}
      {q.data?.map((report) => {
        const kpis = report.kpis;
        return (
          <Card key={report.id} className="space-y-1">
            <p className="font-medium">{report.title}</p>
            <p className="text-xs text-muted">{report.periodKey}</p>
            {kpis.slice(0, 6).map((k) => (
              <p key={k.key} className="text-sm">
                {k.key}: {k.value == null ? tr("Няма налични данни", "No data") : k.unit === "eur" ? formatEUR(k.value, locale) : String(k.value)}
              </p>
            ))}
            <Button
              variant="ghost"
              className="no-print"
              onClick={() => {
                const lines = ["key,value", ...kpis.map((k) => `${k.key},${k.value ?? ""}`)];
                const blob = new Blob([lines.join("\n")], { type: "text/csv" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${report.kind}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              CSV
            </Button>
          </Card>
        );
      })}
    </div>
  );
}

const NOTIF_LABEL: Record<string, [string, string]> = {
  purchase: ["Покупка", "Purchase"],
  registration: ["Регистрация", "Registration"],
  lead: ["Потенциален клиент", "Lead"],
  inquiry: ["Запитване", "Inquiry"],
  message: ["Съобщение", "Message"],
  popular_video: ["Популярно видео", "Popular video"],
  activity_drop: ["Спад", "Drop"],
  site_issue: ["Проблем със сайта", "Site issue"],
  token_expired: ["Изтекъл токен", "Expired token"],
  upcoming_post: ["Предстояща публикация", "Upcoming post"],
  task: ["Задача", "Task"],
};

export function NotificationsPage() {
  const { tr, data } = useApp();
  const q = useQuery({ queryKey: ["notes"], queryFn: () => listNotifications() });
  const client = useQueryClient();
  const prefs = data.profile.notifPrefs;
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Известия", "Notifications")} />
      <Card className="space-y-2">
        <label className="flex min-h-11 items-center justify-between text-sm">
          {tr("Не безпокой", "Do not disturb")}
          <input
            type="checkbox"
            checked={data.profile.dnd}
            onChange={(e) => updatePrefs({ data: { dnd: e.target.checked } }).then(() => client.invalidateQueries({ queryKey: ["shell"] }))}
          />
        </label>
        {NOTIF_KEYS.map((key) => (
          <label key={key} className="flex min-h-11 items-center justify-between text-sm">
            {tr(NOTIF_LABEL[key][0], NOTIF_LABEL[key][1])}
            <input
              type="checkbox"
              checked={prefs[key] !== false}
              onChange={(e) =>
                updatePrefs({ data: { notifPrefs: { [key]: e.target.checked } } }).then(() =>
                  client.invalidateQueries({ queryKey: ["shell"] }),
                )
              }
            />
          </label>
        ))}
        <p className="text-xs text-muted">
          {tr(
            "В приложението известията работят веднага. Web Push изисква VAPID ключове и се проверява в статуса.",
            "In-app notices work now. Web Push needs VAPID keys and is checked on the status screen.",
          )}
        </p>
      </Card>
      <Button variant="outline" onClick={() => markNotificationsRead().then(() => client.invalidateQueries({ queryKey: ["notes"] }))}>
        {tr("Маркирай като прочетени", "Mark read")}
      </Button>
      {q.data && q.data.length === 0 ? <Empty title={tr("Няма налични данни", "No data")} body={tr("Няма известия.", "No notifications.")} /> : null}
      {q.data?.map((n) => (
        <Card key={n.id}>
          <p className="text-sm font-medium">{n.title}</p>
          <p className="text-xs text-muted">{n.body} · {n.read ? tr("прочетено", "read") : tr("ново", "new")}</p>
        </Card>
      ))}
    </div>
  );
}

export function SettingsPage() {
  const { data, tr, setLocale, setTheme, locale } = useApp();
  const [name, setName] = useState(data.profile.displayName);
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Настройки", "Settings")} />
      <Card className="space-y-3">
        <UserButton />
        <Field label={tr("Име", "Name")}>
          <input className={control} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button
          variant="outline"
          onClick={() => updatePrefs({ data: { displayName: name } }).then(() => client.invalidateQueries({ queryKey: ["shell"] }))}
        >
          {tr("Запази името", "Save name")}
        </Button>
        <div className="flex gap-2">
          <Button variant={locale === "bg" ? "primary" : "outline"} onClick={() => setLocale("bg")}>Български</Button>
          <Button variant={locale === "en" ? "primary" : "outline"} onClick={() => setLocale("en")}>English</Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setTheme("dark")}>{tr("Тъмна", "Dark")}</Button>
          <Button variant="outline" onClick={() => setTheme("light")}>{tr("Светла", "Light")}</Button>
        </div>
        <label className="flex min-h-11 items-center justify-between text-sm">
          {tr("Grok е разрешен", "Grok allowed")}
          <input
            type="checkbox"
            checked={data.profile.aiEnabled}
            onChange={(e) => updatePrefs({ data: { aiEnabled: e.target.checked } }).then(() => client.invalidateQueries())}
          />
        </label>
        <p className="text-xs text-muted">{tr("Часова зона", "Time zone")}: Europe/Sofia · EUR · {tr("роля", "role")} {data.role}</p>
      </Card>
    </div>
  );
}

export function StatusPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["status", projectId], queryFn: () => getStatus({ data: { projectId } }) });
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Системен статус", "System status")} />
      {!online ? <p className="text-sm text-warn">{tr("Няма интернет на това устройство.", "This device is offline.")}</p> : null}
      {q.isPending ? <Skeleton /> : null}
      {q.data ? (
        <Card className="space-y-1 text-sm">
          <p>{tr("База", "Database")}: {q.data.database} · {q.data.databaseMode}</p>
          <p>Grok: {q.data.grokKey ? tr("ключът е наличен", "key present") : tr("няма ключ", "no key")}</p>
          <p>{tr("Криптиране на токени", "Token encryption")}: {q.data.encryption ? tr("да", "yes") : tr("не", "no")}</p>
          <p>YouTube OAuth: {q.data.youtubeOAuth ? tr("да", "yes") : tr("не", "no")}</p>
          <p>Facebook OAuth: {q.data.facebookOAuth ? tr("да", "yes") : tr("не", "no")}</p>
          <p>TikTok OAuth: {q.data.tiktokOAuth ? tr("да", "yes") : tr("не", "no")}</p>
          <p>Webhook: {q.data.paymentWebhook ? tr("да", "yes") : tr("не", "no")}</p>
          <p>Web Push: {q.data.push ? tr("да", "yes") : tr("няма VAPID", "no VAPID")}</p>
          <p className="text-xs text-muted">{q.data.scheduler}</p>
          <ul className="pt-2">
            {q.data.integrations.map((i) => (
              <li key={i.provider}>
                {i.provider}: {i.status}
                {i.lastError ? ` — ${i.lastError}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
