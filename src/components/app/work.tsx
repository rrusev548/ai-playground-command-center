import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LEAD_STATUSES, CONTENT_STATUSES } from "@/lib/domain/constants";
import { formatEUR } from "@/lib/domain/metrics";
import { addDays, sofiaDateString } from "@/lib/domain/time";
import {
  askGrok,
  importSocialCsv,
  listContent,
  listGrok,
  listInbox,
  saveContent,
  updateMessage,
} from "@/lib/server/ops.functions";
import { createLead, importLeads, listPipeline, listTasks, saveProduct, saveTask, updateLead } from "@/lib/server/crm.functions";
import { listIntegrations } from "@/lib/server/ops.functions";
import { useApp } from "./app-context";
import { Button, Card, Empty, Field, PageTitle, Skeleton, control } from "./ui";

const LEAD_LABEL: Record<string, [string, string]> = {
  new: ["Нов клиент", "New"],
  research: ["Проучване", "Research"],
  qualified: ["Квалифициран", "Qualified"],
  offer: ["Изпратена оферта", "Offer sent"],
  interested: ["Заинтересован", "Interested"],
  negotiation: ["Преговори", "Negotiation"],
  won: ["Реализирана продажба", "Won"],
  lost: ["Загубена продажба", "Lost"],
};

const CONTENT_LABEL: Record<string, [string, string]> = {
  idea: ["Идея", "Idea"],
  script: ["Сценарий", "Script"],
  production: ["В производство", "In production"],
  ready: ["Готово", "Ready"],
  scheduled: ["Планирано", "Scheduled"],
  published: ["Публикувано", "Published"],
  analyzed: ["Анализирано", "Analyzed"],
};

function errToast(err: unknown) {
  toast.error(err instanceof Error ? err.message : "Error");
}

export function SocialPage() {
  const { data, tr, locale } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({
    queryKey: ["integrations", projectId],
    queryFn: () => listIntegrations({ data: { projectId } }),
  });
  const [csv, setCsv] = useState("");
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle
        title={tr("Социални мрежи", "Social")}
        hint={tr("Празни карти означават, че няма успешна синхронизация.", "Empty cards mean there is no successful sync.")}
      />
      {q.isPending ? <Skeleton /> : null}
      {q.data?.items
        .filter((i) => ["youtube", "facebook", "tiktok"].includes(i.provider))
        .map((item) => (
          <Card key={item.provider}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium capitalize">{item.provider}</p>
              <span className="text-xs text-muted">{item.status}</span>
            </div>
            <p className="text-sm text-muted">{item.accountLabel ?? tr("Няма свързан акаунт", "No connected account")}</p>
            {item.lastError ? <p className="text-xs text-danger">{item.lastError}</p> : null}
            <p className="text-xs text-muted">
              {item.lastSyncAt
                ? new Date(item.lastSyncAt).toLocaleString(locale === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })
                : tr("Няма синхронизация", "Never synced")}
              {" · "}
              {item.health}
            </p>
          </Card>
        ))}
      <Card>
        <p className="mb-2 text-sm font-medium">{tr("Ръчен CSV импорт", "Manual CSV import")}</p>
        <p className="mb-2 text-xs text-muted">
          provider,metric,value,period_start,period_end {tr("или", "or")} provider,title,url,views,likes,comments,shares
        </p>
        <textarea className={control} rows={4} value={csv} onChange={(e) => setCsv(e.target.value)} />
        <Button
          className="mt-2"
          onClick={() =>
            importSocialCsv({ data: { projectId, csv } })
              .then((res) => {
                toast.success(`${res.metrics} / ${res.posts}`);
                setCsv("");
                void client.invalidateQueries({ queryKey: ["dashboard"] });
                void client.invalidateQueries({ queryKey: ["activity"] });
              })
              .catch(errToast)
          }
        >
          {tr("Импортирай като ръчни данни", "Import as manual data")}
        </Button>
      </Card>
    </div>
  );
}

export function BusinessPage() {
  const { data, tr, locale } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["pipeline", projectId], queryFn: () => listPipeline({ data: { projectId } }) });
  const [status, setStatus] = useState("all");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState("");
  const [value, setValue] = useState("");
  const [product, setProduct] = useState("");
  const [price, setPrice] = useState("");
  const [csv, setCsv] = useState("");
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["pipeline"] });
    void client.invalidateQueries({ queryKey: ["dashboard"] });
    void client.invalidateQueries({ queryKey: ["activity"] });
    void client.invalidateQueries({ queryKey: ["recs"] });
  };
  const leads = (q.data?.leads ?? []).filter((l) => status === "all" || l.status === status);
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Продажби и CRM", "Sales and CRM")} hint={tr("Статусите се местят ръчно. Печалбата идва само от въведени продажби.", "Statuses move by hand. Revenue comes only from recorded sales.")} />
      <Card className="space-y-2">
        <Field label={tr("Нов потенциален клиент", "New lead")}>
          <input className={control} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <input className={control} placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={control} placeholder={tr("източник", "source")} value={source} onChange={(e) => setSource(e.target.value)} />
        </div>
        <input className={control} inputMode="decimal" placeholder={tr("очаквана стойност EUR", "expected EUR")} value={value} onChange={(e) => setValue(e.target.value)} />
        <Button
          onClick={() =>
            createLead({
              data: {
                projectId,
                name,
                email,
                source,
                expectedValueCents: value ? Math.round(Number(value) * 100) : null,
              },
            })
              .then(() => {
                setName("");
                setEmail("");
                setSource("");
                setValue("");
                toast.success(tr("Добавен", "Added"));
                void refresh();
              })
              .catch(errToast)
          }
        >
          {tr("Добави", "Add")}
        </Button>
      </Card>
      <select className={control} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="all">{tr("Всички статуси", "All statuses")}</option>
        {LEAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {tr(LEAD_LABEL[s][0], LEAD_LABEL[s][1])}
          </option>
        ))}
      </select>
      {q.isPending ? <Skeleton /> : null}
      {leads.length === 0 && !q.isPending ? (
        <Empty title={tr("Няма налични данни", "No data")} body={tr("Добави първия потенциален клиент.", "Add the first lead.")} />
      ) : null}
      {leads.map((lead) => (
        <Card key={lead.id} className="space-y-2">
          <p className="font-medium">{lead.name}</p>
          <p className="text-xs text-muted">
            {[lead.email, lead.source, lead.expectedValueCents != null ? formatEUR(lead.expectedValueCents, locale) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <select
            className={control}
            value={lead.status}
            onChange={(e) =>
              updateLead({ data: { projectId, leadId: lead.id, status: e.target.value } })
                .then(() => refresh())
                .catch(errToast)
            }
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tr(LEAD_LABEL[s][0], LEAD_LABEL[s][1])}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              className={control}
              type="number"
              min={0}
              max={100}
              placeholder={tr("оценка 0-100", "score 0-100")}
              defaultValue={lead.score ?? ""}
              onBlur={(e) => {
                if (e.target.value === "") return;
                updateLead({
                  data: { projectId, leadId: lead.id, score: Number(e.target.value), scoreNote: tr("Ръчна оценка", "Manual score") },
                }).catch(errToast);
              }}
            />
            <input
              className={control}
              placeholder={tr("бележка", "note")}
              onBlur={(e) => {
                if (!e.target.value.trim()) return;
                updateLead({ data: { projectId, leadId: lead.id, note: e.target.value } })
                  .then(() => {
                    e.target.value = "";
                  })
                  .catch(errToast);
              }}
            />
          </div>
          {lead.scoreSource ? (
            <p className="text-xs text-muted">
              {tr("Оценка", "Score")}: {lead.score} · {lead.scoreSource}
              {lead.scoreNote ? ` · ${lead.scoreNote}` : ""}
            </p>
          ) : null}
        </Card>
      ))}
      <Card className="space-y-2">
        <p className="text-sm font-medium">{tr("Импорт на контакти", "Import contacts")}</p>
        <textarea className={control} rows={3} placeholder={"name,email,phone,source"} value={csv} onChange={(e) => setCsv(e.target.value)} />
        <Button
          variant="outline"
          onClick={() =>
            importLeads({ data: { projectId, csv } })
              .then((res) => {
                toast.success(String(res.count));
                setCsv("");
                void refresh();
              })
              .catch(errToast)
          }
        >
          CSV
        </Button>
      </Card>
      <Card className="space-y-2">
        <p className="text-sm font-medium">{tr("Продукт", "Product")}</p>
        <input className={control} value={product} onChange={(e) => setProduct(e.target.value)} placeholder={tr("име", "name")} />
        <input className={control} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="EUR" inputMode="decimal" />
        <Button
          variant="outline"
          onClick={() =>
            saveProduct({ data: { projectId, name: product, priceCents: Math.round(Number(price || 0) * 100) } })
              .then(() => {
                setProduct("");
                setPrice("");
                void refresh();
              })
              .catch(errToast)
          }
        >
          {tr("Запази продукт", "Save product")}
        </Button>
        <ul className="text-sm">
          {q.data?.products.map((p) => (
            <li key={p.id}>
              {p.name} · {formatEUR(p.priceCents, locale)}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <p className="mb-2 text-sm font-medium">{tr("Поръчки", "Orders")}</p>
        {q.data && q.data.orders.length === 0 ? (
          <Empty title={tr("Няма налични данни", "No data")} body={tr("Появяват се при реализирана продажба или платежен webhook.", "They appear when a deal is won or a payment webhook arrives.")} />
        ) : null}
        <ul className="space-y-1 text-sm">
          {q.data?.orders.map((o) => (
            <li key={o.id}>
              {o.title} · {formatEUR(o.amountCents, locale)} · {o.source ?? o.status}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

const PROMPTS: [string, string][] = [
  ["Анализирай бизнеса ми днес.", "Analyze my business today."],
  ["Кое съдържание се представя най-добре според наличните данни?", "Which content performs best in the available data?"],
  ["Коя социална мрежа води най-много клиенти към сайта?", "Which network sends the most clients to the site?"],
  ["Какво да публикувам днес?", "What should I publish today?"],
  ["Направи ми седмичен маркетинг план.", "Make a weekly marketing plan."],
  ["Анализирай потенциалните клиенти.", "Analyze the leads."],
  ["Къде губим продажби?", "Where are we losing sales?"],
  ["Какви задачи трябва да изпълня днес?", "What tasks should I do today?"],
];

export function GrokPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["grok", projectId], queryFn: () => listGrok({ data: { projectId } }) });
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title="Grok" hint={tr("Ползва само данни от системата. Не обещава продажби.", "Uses only system data. It does not promise sales.")} />
      {q.isPending ? <Skeleton /> : null}
      {q.data && !q.data.keyPresent ? (
        <Empty
          title={tr("Grok не е активиран", "Grok is not activated")}
          body={tr(
            "Липсва сървърен XAI_API_KEY. Останалата част от приложението работи.",
            "The server XAI_API_KEY is missing. The rest of the app still works.",
          )}
        />
      ) : null}
      {q.data && !q.data.aiEnabled ? (
        <Empty title={tr("AI е изключен", "AI is off")} body={tr("Включи го от Настройки.", "Turn it on in Settings.")} />
      ) : null}
      {q.data ? (
        <p className="text-xs text-muted">
          {tr("Остават", "Remaining")} {q.data.remaining}/{q.data.limit}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        {PROMPTS.map(([bg, en]) => (
          <button key={bg} type="button" className="min-h-11 rounded-xl border border-border px-3 text-left text-sm" onClick={() => setPrompt(tr(bg, en))}>
            {tr(bg, en)}
          </button>
        ))}
      </div>
      <textarea className={control} rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <Button
        disabled={pending || !q.data?.keyPresent || !q.data.aiEnabled}
        onClick={() => {
          setPending(true);
          askGrok({ data: { projectId, prompt } })
            .then((res) => {
              if (!res.ok) {
                toast.error(res.code);
                return;
              }
              setPrompt("");
              void client.invalidateQueries({ queryKey: ["grok"] });
            })
            .catch(errToast)
            .finally(() => setPending(false));
        }}
      >
        {pending ? tr("Мисли…", "Thinking…") : tr("Изпрати", "Send")}
      </Button>
      <div className="space-y-2">
        {q.data?.messages.map((m, i) => (
          <Card key={`${m.createdAt}-${i}`} className={m.role === "assistant" ? "border-primary/40" : ""}>
            <p className="text-xs text-muted">{m.role}</p>
            <p className="whitespace-pre-wrap text-sm">{m.content}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function InboxPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const [channel, setChannel] = useState("");
  const q = useQuery({
    queryKey: ["inbox", projectId, channel],
    queryFn: () => listInbox({ data: { projectId, channel: channel || undefined } }),
  });
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Входящи", "Inbox")} hint={tr("Няма автоматично изпращане на AI отговори.", "AI replies are never sent automatically.")} />
      <select className={control} value={channel} onChange={(e) => setChannel(e.target.value)}>
        <option value="">{tr("Всички източници", "All sources")}</option>
        <option value="website">Website</option>
        <option value="youtube">YouTube</option>
        <option value="facebook">Facebook</option>
        <option value="tiktok">TikTok</option>
      </select>
      {q.isPending ? <Skeleton /> : null}
      {q.data && q.data.length === 0 ? <Empty title={tr("Няма налични данни", "No data")} body={tr("Коментари и запитвания се появяват след синхронизация или събитие от сайта.", "Comments and inquiries appear after a sync or a site event.")} /> : null}
      {q.data?.map((m) => (
        <Card key={m.id}>
          <p className="text-xs text-muted">{m.channel} · {m.unread ? tr("ново", "new") : tr("прочетено", "read")}</p>
          <p className="text-sm font-medium">{m.author ?? tr("Без име", "No name")}</p>
          <p className="text-sm">{m.body}</p>
          <div className="mt-2 flex gap-2">
            <Button variant="ghost" onClick={() => updateMessage({ data: { projectId, messageId: m.id, unread: !m.unread } }).then(() => client.invalidateQueries({ queryKey: ["inbox"] }))}>
              {m.unread ? tr("Прочетено", "Read") : tr("Непрочетено", "Unread")}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                updateMessage({ data: { projectId, messageId: m.id, makeLead: true } })
                  .then(() => {
                    toast.success(tr("Прехвърлен към CRM", "Moved to CRM"));
                    void client.invalidateQueries({ queryKey: ["inbox"] });
                  })
                  .catch(errToast)
              }
            >
              CRM
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ContentPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["content", projectId], queryFn: () => listContent({ data: { projectId } }) });
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("tiktok");
  const [body, setBody] = useState("");
  const [hook, setHook] = useState("");
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Публикации", "Content")} hint={tr("Автоматично публикуване не е включено.", "Automatic publishing is not enabled.")} />
      <Card className="space-y-2">
        <select className={control} value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="youtube">YouTube</option>
          <option value="tiktok">TikTok</option>
          <option value="facebook">Facebook</option>
        </select>
        <input className={control} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("заглавие", "title")} />
        <input className={control} value={hook} onChange={(e) => setHook(e.target.value)} placeholder={tr("hook — шаблон, не AI", "hook — template, not AI")} />
        <textarea className={control} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr("описание", "description")} />
        <Button
          onClick={() =>
            saveContent({ data: { projectId, platform, title, hook, body, status: "idea" } })
              .then(() => {
                setTitle("");
                setBody("");
                setHook("");
                void client.invalidateQueries({ queryKey: ["content"] });
                void client.invalidateQueries({ queryKey: ["activity"] });
              })
              .catch(errToast)
          }
        >
          {tr("Запази идея", "Save idea")}
        </Button>
        <button
          type="button"
          className="min-h-11 text-left text-sm text-primary"
          onClick={() => setHook(tr("Спри скрола: един конкретен резултат за 3 секунди.", "Stop the scroll: one concrete result in 3 seconds."))}
        >
          {tr("Постави структурен шаблон", "Insert a structural template")}
        </button>
      </Card>
      {q.isPending ? <Skeleton /> : null}
      {q.data && q.data.length === 0 ? <Empty title={tr("Няма налични данни", "No data")} body={tr("Няма идеи още.", "No ideas yet.")} /> : null}
      {q.data?.map((item) => (
        <Card key={item.id}>
          <p className="text-xs text-muted">{item.platform}</p>
          <p className="font-medium">{item.title}</p>
          {item.hook ? <p className="text-sm">{item.hook}</p> : null}
          <select
            className={`${control} mt-2`}
            value={item.status}
            onChange={(e) =>
              saveContent({
                data: {
                  projectId,
                  id: item.id,
                  platform: item.platform,
                  title: item.title,
                  body: item.body ?? "",
                  hook: item.hook ?? "",
                  status: e.target.value,
                  scheduledAt: item.scheduledAt,
                  assetUrl: item.assetUrl ?? "",
                  publishedUrl: item.publishedUrl ?? "",
                },
              }).then(() => {
                void client.invalidateQueries({ queryKey: ["content"] });
                void client.invalidateQueries({ queryKey: ["activity"] });
              })
            }
          >
            {CONTENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tr(CONTENT_LABEL[s][0], CONTENT_LABEL[s][1])}
              </option>
            ))}
          </select>
        </Card>
      ))}
    </div>
  );
}

export function TasksPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["tasks", projectId], queryFn: () => listTasks({ data: { projectId } }) });
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const client = useQueryClient();
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Задачи", "Tasks")} />
      <Card className="space-y-2">
        <input className={control} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("задача", "task")} />
        <input className={control} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        <Button
          onClick={() =>
            saveTask({ data: { projectId, title, dueAt: due ? new Date(due).toISOString() : null } })
              .then(() => {
                setTitle("");
                setDue("");
                void client.invalidateQueries({ queryKey: ["tasks"] });
                void client.invalidateQueries({ queryKey: ["dashboard"] });
                void client.invalidateQueries({ queryKey: ["activity"] });
              })
              .catch(errToast)
          }
        >
          {tr("Добави", "Add")}
        </Button>
      </Card>
      {q.isPending ? <Skeleton /> : null}
      {q.data && q.data.length === 0 ? <Empty title={tr("Няма налични данни", "No data")} body={tr("Няма задачи.", "No tasks.")} /> : null}
      {q.data?.map((task) => (
        <Card key={task.id} className="flex items-center justify-between gap-2">
          <div>
            <p className={task.status === "done" ? "text-muted line-through" : "font-medium"}>{task.title}</p>
            <p className="text-xs text-muted">{task.dueAt ? new Date(task.dueAt).toLocaleString("bg-BG", { timeZone: "Europe/Sofia" }) : tr("без срок", "no due date")}</p>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              saveTask({
                data: { projectId, taskId: task.id, title: task.title, status: task.status === "done" ? "open" : "done", dueAt: task.dueAt },
              }).then(() => {
                void client.invalidateQueries({ queryKey: ["tasks"] });
                void client.invalidateQueries({ queryKey: ["dashboard"] });
                void client.invalidateQueries({ queryKey: ["activity"] });
              })
            }
          >
            {task.status === "done" ? tr("Върни", "Reopen") : tr("Готово", "Done")}
          </Button>
        </Card>
      ))}
    </div>
  );
}

export function CalendarPage() {
  const { data, tr } = useApp();
  const projectId = data.activeProjectId!;
  const q = useQuery({ queryKey: ["content", projectId], queryFn: () => listContent({ data: { projectId } }) });
  const [cursor, setCursor] = useState(sofiaDateString().slice(0, 7));
  function shift(delta: number) {
    const [y, m] = cursor.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    setCursor(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const days = useMemo(() => {
    const start = `${cursor}-01`;
    const list: string[] = [];
    let day = start;
    let guard = 0;
    while (day.slice(0, 7) === cursor && guard < 32) {
      list.push(day);
      day = addDays(day, 1);
      guard += 1;
    }
    const weekday = new Date(`${start}T12:00:00Z`).getUTCDay();
    const pad = (weekday + 6) % 7;
    return { list, pad };
  }, [cursor]);
  const marked = new Set((q.data ?? []).map((i) => (i.scheduledAt ? i.scheduledAt.slice(0, 10) : "")).filter(Boolean));
  return (
    <div className="space-y-3">
      <PageTitle title={tr("Календар", "Calendar")} hint={tr("Планирани публикации. Няма автоматично качване.", "Scheduled posts. Nothing is auto-published.")} />
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => shift(-1)}>
          ←
        </Button>
        <p className="font-mono text-sm">{cursor}</p>
        <Button variant="ghost" onClick={() => shift(1)}>
          →
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {["П", "В", "С", "Ч", "П", "С", "Н"].map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: days.pad }).map((_, i) => (
          <span key={`p-${i}`} />
        ))}
        {days.list.map((day) => (
          <div key={day} className="grid min-h-11 place-items-center rounded-lg border border-border text-sm">
            <span>
              {Number(day.slice(8))}
              {marked.has(day) ? <span className="ml-0.5 text-primary">•</span> : null}
            </span>
          </div>
        ))}
      </div>
      {(q.data ?? []).filter((i) => i.scheduledAt).length === 0 ? (
        <Empty title={tr("Няма налични данни", "No data")} body={tr("Няма планиран час.", "Nothing is scheduled.")} />
      ) : null}
      {q.data?.filter((i) => i.scheduledAt).map((i) => (
        <Card key={i.id}>
          <p className="text-xs text-muted">{i.scheduledAt}</p>
          <p>{i.title}</p>
        </Card>
      ))}
    </div>
  );
}
