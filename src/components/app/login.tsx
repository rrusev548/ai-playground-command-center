import { useState } from "react";
import { authClient, GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { Button, control, Field } from "./ui";

export function LoginScreen() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [locale, setLocale] = useState<"bg" | "en">(() =>
    typeof localStorage !== "undefined" && localStorage.getItem("aip-locale") === "en" ? "en" : "bg",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tr = (bg: string, en: string) => (locale === "en" ? en : bg);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (mode === "up") {
        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.trim().split("@")[0] || "Owner",
          callbackURL: "/",
        });
        if (res.error) throw new Error(res.error.message || "signup");
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
          callbackURL: "/",
        });
        if (res.error) throw new Error(res.error.message || "signin");
      }
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Входът не успя.", "Sign-in failed."));
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-end px-5 pb-10 pt-16">
      <div className="mb-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary font-mono text-sm font-semibold text-primary-fg">
          AIP
        </div>
        <p className="font-mono text-xs tracking-widest text-primary">COMMAND CENTER</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">AI Playground</h1>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Управление на бизнеса от телефона. Без измислени числа — показваме само реални данни.",
            "Run the business from your phone. No invented numbers — only real data.",
          )}
        </p>
      </div>
      <div className="space-y-2">
        {GROK_PROVIDERS.map((p) => (
          <Button
            key={p.providerId}
            variant="outline"
            className="w-full"
            onClick={() => signIn(p.providerId, { callbackURL: "/" })}
          >
            {tr("Продължи с", "Continue with")} {p.label}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-4 space-y-3">
        {mode === "up" ? (
          <Field label={tr("Име", "Name")}>
            <input className={control} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
        ) : null}
        <Field label={tr("Имейл", "Email")}>
          <input className={control} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label={tr("Парола", "Password")}>
          <input
            className={control}
            type="password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? tr("Моля, изчакай…", "Please wait…") : mode === "up" ? tr("Създай профил", "Create account") : tr("Вход", "Sign in")}
        </Button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm">
        <button
          type="button"
          className="min-h-11 text-muted underline-offset-2 hover:underline"
          onClick={() => setMode(mode === "in" ? "up" : "in")}
        >
          {mode === "in" ? tr("Нямаш профил? Регистрация", "Need an account? Register") : tr("Вече имаш профил? Вход", "Already registered? Sign in")}
        </button>
        <button
          type="button"
          className="min-h-11 font-mono text-xs text-primary"
          onClick={() => {
            const next = locale === "bg" ? "en" : "bg";
            setLocale(next);
            localStorage.setItem("aip-locale", next);
          }}
        >
          {locale === "bg" ? "EN" : "БГ"}
        </button>
      </div>
    </main>
  );
}

export function BootScreen() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <div className="mx-auto mb-3 h-11 w-11 animate-pulse rounded-xl bg-primary" />
        <p className="font-medium">Зареждане…</p>
        <p className="text-sm text-muted">AI Playground Command Center</p>
      </div>
    </main>
  );
}
