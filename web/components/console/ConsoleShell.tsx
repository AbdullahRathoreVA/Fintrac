"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BrainCircuit,
  Database,
  FlaskConical,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  ShieldCheck,
  Siren,
  X,
} from "lucide-react";
import { AuthProvider, useAuth } from "./AuthContext";
import { ToastProvider } from "@/components/ui/Toast";
import { Logo } from "@/components/ui/Logo";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/alerts", label: "Alert queue", icon: Siren },
  { href: "/app/simulate", label: "Scenario lab", icon: FlaskConical },
  { href: "/app/links", label: "Link checker", icon: Link2 },
  { href: "/app/model", label: "Model lab", icon: BrainCircuit },
  { href: "/app/data", label: "Data card", icon: Database },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {NAV.map((n) => {
        const active = n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(`${n.href}/`);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-white/[0.07] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100",
              )}
            >
              {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-cyan-300" aria-hidden />}
              <n.icon className={cn("h-4 w-4", active ? "text-cyan-300" : "text-slate-500 group-hover:text-slate-300")} aria-hidden />
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarFooter() {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
      <p className="flex items-center gap-2 text-xs font-medium text-slate-200">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden /> Decision support only
      </p>
      <p className="mt-1 text-[0.7rem] leading-relaxed text-slate-500">
        FinTrac never blocks a transaction. Analysts make every decision. All data is synthetic.
      </p>
    </div>
  );
}

function UserMenu() {
  const { user, signOut } = useAuth();
  const initials = (user?.name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium leading-tight text-white">{user?.name ?? "…"}</p>
        <p className="text-[0.7rem] capitalize text-slate-400">{user?.role ?? ""}</p>
      </div>
      <span
        className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-cyan-300/40 to-violet-400/40 text-xs font-semibold text-white ring-1 ring-white/15"
        aria-hidden
      >
        {initials || "·"}
      </span>
      {user && (
        <Badge tone={user.role === "supervisor" ? "violet" : "cyan"} className="capitalize sm:hidden">
          {user.role}
        </Badge>
      )}
      <button
        type="button"
        onClick={signOut}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        <span className="hidden md:inline">Sign out</span>
      </button>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { ready } = useAuth();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.06] bg-ink-950/70 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/" className="mb-8 w-fit rounded-lg px-2" aria-label="FinTrac home">
          <Logo />
        </Link>
        <nav aria-label="Console" className="flex-1">
          <NavLinks />
        </nav>
        <SidebarFooter />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm" onClick={() => setOpen(false)} aria-hidden />
          <aside
            id="console-drawer"
            className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-white/[0.08] bg-ink-900 px-4 py-5"
            aria-label="Console navigation"
          >
            <div className="mb-8 flex items-center justify-between px-2">
              <Logo />
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-400 hover:text-white" aria-label="Close navigation">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Console" className="flex-1">
              <NavLinks onNavigate={() => setOpen(false)} />
            </nav>
            <SidebarFooter />
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-ink-950/70 px-4 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/[0.06] lg:hidden"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="console-drawer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/app" className="rounded-lg lg:hidden" aria-label="Console dashboard">
            <Logo className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
          </Link>
          <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-slate-400 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
            Analyst console · synthetic data
          </span>
        </div>
        <UserMenu />
      </header>

      <main id="main" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {ready ? children : <div className="h-[60vh]" aria-busy="true" />}
      </main>
    </div>
  );
}

export function ConsoleShell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ToastProvider>
        <Frame>{children}</Frame>
      </ToastProvider>
    </AuthProvider>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
