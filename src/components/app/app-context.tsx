import { createContext, useContext } from "react";
import type { getShell } from "@/lib/server/workspace.functions";

export type ShellData = Awaited<ReturnType<typeof getShell>>;

export type AppCtx = {
  data: ShellData;
  locale: "bg" | "en";
  tr: (bg: string, en: string) => string;
  refresh: () => void;
  setLocale: (locale: "bg" | "en") => void;
  setTheme: (theme: "dark" | "light") => void;
  setProject: (projectId: string) => void;
};

export const AppContext = createContext<AppCtx | null>(null);

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("missing shell");
  return value;
}
