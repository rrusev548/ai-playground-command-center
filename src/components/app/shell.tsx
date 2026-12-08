import { useEffect, useState } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, LayoutDashboard, Menu, Share2, Sparkles } from "lucide-react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getShell, setActiveProject, updatePrefs } from "@/lib/server/workspace.functions";
import { cn } from "@/lib/cn";
import { BootScreen, LoginScreen } from "./login";
import { AppContext, type AppCtx } from "./app-context";

const NAV = [
  { to: "/", labelBg: "Начало", labelEn: "Home", icon: LayoutDashboard },
  { to: "/social", labelBg: "Социални", labelEn: "Social", icon: Share2 },
  { to: "/business", labelBg: "Бизнес", labelEn: "Business", icon: Briefcase },
  { to: "/grok", labelBg: "Grok", labelEn: "Grok", icon: Sparkles },
  { to: "/more", labelBg: "Още", labelEn: "More", icon: Menu },
] as const;

export function AppLayout() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <LoginScreen />;
  return <Authed />;
}

function Authed() {
  const query = useQuery({ queryKey: ["shell"], queryFn: () => getShell() });
  const client = useQueryClient();
  const [locale, setLocaleState] = useState<"bg" | "en">("bg");
  const [theme, setThemeState] = useState<"dark" | "light">("dark");

  useEffect(() => {
    if (!query.data) return;
    setLocaleState(query.data.profile.locale === "en" ? "en" : "bg");
    setThemeState(query.data.profile.theme === "light" ? "light" : "dark");
  }, [query.data]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme !== "light");
    localStorage.setItem("aip-theme", theme);
    localStorage.setItem("aip-locale", locale);
  }, [locale, theme]);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js");
  }, []);

  if (query.isPending) return <BootScreen />;
  if (query.isError || !query.data?.activeProjectId) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-medium">Няма достъп до работното пространство.</p>
          <p className="mt-1 text-sm text-muted">{query.error instanceof Error ? query.error.message : ""}</p>
          <button type="button" className="mt-4 min-h-11 text-primary" onClick={() => query.refetch()}>
            Опитай отново
          </button>
        </div>
      </main>
    );
  }

  const data = query.data;
  const tr = (bg: string, en: string) => (locale === "en" ? en : bg);
  const ctx: AppCtx = {
    data,
    locale,
    tr,
    refresh: () => {
      void client.invalidateQueries();
    },
    setLocale: (next) => {
      setLocaleState(next);
      void updatePrefs({ data: { locale: next } });
    },
    setTheme: (next) => {
      setThemeState(next);
      void updatePrefs({ data: { theme: next } });
    },
    setProject: (projectId) => {
      void setActiveProject({ data: { projectId } }).then(() => client.invalidateQueries());
    },
  };

  return (
    <AppContext.Provider value={ctx}>
      <div className="mx-auto min-h-dvh max-w-3xl pb-24">
        <header className="sticky top-0 z-20 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs tracking-widest text-primary">AI PLAYGROUND</p>
              <p className="truncate text-sm text-muted">{data.workspace?.name}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" className="min-h-11 min-w-11 rounded-xl text-sm font-medium" onClick={() => ctx.setTheme(theme === "dark" ? "light" : "dark")}>
                {theme === "dark" ? tr("Светло", "Light") : tr("Тъмно", "Dark")}
              </button>
              <button type="button" className="min-h-11 min-w-11 rounded-xl font-mono text-xs text-primary" onClick={() => ctx.setLocale(locale === "bg" ? "en" : "bg")}>
                {locale === "bg" ? "EN" : "БГ"}
              </button>
            </div>
          </div>
          <label className="mt-2 block">
            <span className="sr-only">{tr("Проект", "Project")}</span>
            <select
              className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm"
              value={data.activeProjectId ?? ""}
              onChange={(e) => ctx.setProject(e.target.value)}
            >
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </header>
        <main className="rise px-4 py-4">
          <Outlet />
        </main>
        <BottomNav tr={tr} />
      </div>
    </AppContext.Provider>
  );
}

function BottomNav({ tr }: { tr: (bg: string, en: string) => string }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        {NAV.map((item) => {
          const active = item.to === "/more"
            ? !["/", "/social", "/business", "/grok"].includes(path)
            : path === item.to;
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs",
                active ? "text-primary" : "text-muted",
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} />
              {tr(item.labelBg, item.labelEn)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
