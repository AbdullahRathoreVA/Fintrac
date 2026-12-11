"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck, UserCog, UserRound } from "lucide-react";
import { api, errorMessage, getToken, saveSession, ApiError } from "@/lib/api";
import type { LoginResponse } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { InlineError } from "@/components/ui/States";
import { cn } from "@/components/ui/cn";

const DEMO = [
  {
    email: "analyst@fintrac.app",
    password: "Analyst@123",
    role: "Analyst",
    icon: UserRound,
    blurb: "Works the alert queue, adds notes and closes cases.",
  },
  {
    email: "supervisor@fintrac.app",
    password: "Supervisor@123",
    role: "Supervisor",
    icon: UserCog,
    blurb: "Can also assign cases to others and reopen closed ones.",
  },
];

function safeNext(): string {
  if (typeof window === "undefined") return "/app";
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/app") ? n : "/app";
}

export function LoginView() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (getToken()) router.replace(safeNext());
  }, [router]);

  const signIn = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    const t = window.setTimeout(() => setSlow(true), 3500);
    try {
      const res = await api<LoginResponse>("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
        auth: false,
      });
      saveSession(res.access_token, res.user);
      router.replace(safeNext());
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Incorrect email or password." : errorMessage(err));
      setBusy(false);
    } finally {
      window.clearTimeout(t);
      setSlow(false);
    }
  };

  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-white/[0.06] p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-[radial-gradient(40rem_30rem_at_20%_20%,rgb(34_211_238/0.12),transparent_60%),radial-gradient(30rem_30rem_at_90%_90%,rgb(139_124_246/0.14),transparent_60%)]" aria-hidden />
        <Link href="/" className="relative w-fit rounded-lg" aria-label="FinTrac home">
          <Logo />
        </Link>
        <div className="relative max-w-lg">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-white">
            Every alert comes with <span className="text-gradient">its reasons.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-400">
            Review risk alerts, see which factors moved each score, and record a decision your team can stand behind.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            {[
              "Calibrated risk with plain-language explanations",
              "Customer activity, linked devices and payees in one view",
              "Notes, assignments and a complete audit trail",
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">
          Decision support only — FinTrac never blocks transactions or makes decisions about people.
        </p>
      </section>

      <section className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/" className="rounded-lg lg:hidden" aria-label="FinTrac home">
            <Logo />
          </Link>
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-slate-400 hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h2 className="text-2xl font-semibold tracking-tight text-white">Sign in to the console</h2>
          <p className="mt-1.5 text-sm text-slate-400">Use a demo account below, or your own credentials.</p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {DEMO.map((d) => {
              const active = email === d.email;
              return (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.password);
                    setError(null);
                    window.setTimeout(() => submitRef.current?.focus(), 0);
                  }}
                  className={cn(
                    "glass rounded-2xl p-4 text-left transition hover:border-cyan-300/30",
                    active && "border-cyan-300/50 bg-cyan-300/[0.06]",
                  )}
                  aria-label={`Fill in the demo ${d.role.toLowerCase()} account`}
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-white">
                    <d.icon className="h-4 w-4 text-cyan-300" aria-hidden /> Demo {d.role.toLowerCase()}
                  </span>
                  <span className="mt-1 block font-mono text-[0.7rem] text-slate-400">{d.email}</span>
                  <span className="mt-2 block text-xs leading-relaxed text-slate-400">{d.blurb}</span>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-cyan-200">
                    <KeyRound className="h-3 w-3" aria-hidden /> {active ? "Filled — press Sign in" : "Click to fill"}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={signIn} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organisation.com"
                required
              />
            </div>
            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  className="field pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-white"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <InlineError message={error} />
            {slow && (
              <p role="status" className="text-xs text-cyan-200/80">
                Waking up the server — the first sign-in after a quiet period can take a few seconds.
              </p>
            )}
            <Button ref={submitRef} type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
              Sign in <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </form>
          <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
            All data in this console is synthetic and generated for the project.
          </p>
        </div>
      </section>
    </main>
  );
}
