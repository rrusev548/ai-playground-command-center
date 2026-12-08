export type RecInput = {
  today: string;
  visits: number | null;
  prevVisits: number | null;
  revenueCents: number | null;
  prevRevenueCents: number | null;
  staleLeadIds: { id: string; name: string }[];
  overdueTasks: { id: string; title: string }[];
  brokenIntegrations: { provider: string; error: string }[];
  trackingSilent: boolean;
  hotPosts: { title: string; views: number }[];
};

export type Recommendation = {
  fingerprint: string;
  title: string;
  body: string;
  source: string;
  priority: "high" | "medium" | "low";
  taskTitle: string;
};

export function detectRecommendations(input: RecInput): Recommendation[] {
  const out: Recommendation[] = [];

  if (
    input.visits != null &&
    input.prevVisits != null &&
    input.prevVisits >= 10 &&
    input.visits <= input.prevVisits * 0.8
  ) {
    out.push({
      fingerprint: `visits_drop:${input.today}`,
      title: "Спад в посещенията",
      body: `Посещенията са ${input.visits} спрямо ${input.prevVisits} в предходния период (източник: проследяване на сайта).`,
      source: "analytics_events",
      priority: "high",
      taskTitle: "Провери спада в посещенията",
    });
  }

  if (
    input.revenueCents != null &&
    input.prevRevenueCents != null &&
    input.prevRevenueCents >= 1000 &&
    input.revenueCents <= input.prevRevenueCents * 0.8
  ) {
    out.push({
      fingerprint: `revenue_drop:${input.today}`,
      title: "Спад в приходите",
      body: `Потвърдените приходи са по-ниски от предходния равностоен период (източник: плащания).`,
      source: "payments",
      priority: "high",
      taskTitle: "Прегледай спада в приходите",
    });
  }

  for (const lead of input.staleLeadIds.slice(0, 5)) {
    out.push({
      fingerprint: `lead_stale:${lead.id}`,
      title: "Необработен потенциален клиент",
      body: `${lead.name} е все още „нов“ повече от 48 часа.`,
      source: "leads",
      priority: "medium",
      taskTitle: `Свържи се с ${lead.name}`,
    });
  }

  for (const task of input.overdueTasks.slice(0, 5)) {
    out.push({
      fingerprint: `task_overdue:${task.id}`,
      title: "Пропусната задача",
      body: `„${task.title}“ е с изтекъл срок.`,
      source: "tasks",
      priority: "medium",
      taskTitle: task.title,
    });
  }

  for (const item of input.brokenIntegrations) {
    out.push({
      fingerprint: `integration_down:${item.provider}`,
      title: "Прекъсната интеграция",
      body: `${item.provider}: ${item.error || "няма успешна проверка"}`,
      source: "integrations",
      priority: "high",
      taskTitle: `Поправи интеграцията ${item.provider}`,
    });
  }

  if (input.trackingSilent) {
    out.push({
      fingerprint: `tracking_silent:${input.today}`,
      title: "Проследяването мълчи",
      body: "Има исторически събития от сайта, но няма ново повече от 48 часа.",
      source: "analytics_events",
      priority: "medium",
      taskTitle: "Провери tracking кода на сайта",
    });
  }

  for (const post of input.hotPosts.slice(0, 2)) {
    out.push({
      fingerprint: `hot_post:${post.title}:${input.today}`,
      title: "Успешна публикация",
      body: `„${post.title}“ има ${post.views} гледания — над медианата на наличните публикации.`,
      source: "social_posts",
      priority: "low",
      taskTitle: `Направи продължение на „${post.title}“`,
    });
  }

  return out;
}
