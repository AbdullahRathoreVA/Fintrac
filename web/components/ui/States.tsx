"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CloudOff, Inbox, RotateCw } from "lucide-react";
import type { ApiError } from "@/lib/api";
import { Button } from "./Button";
import { cn } from "./cn";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

export function EmptyState({
  title,
  body,
  icon,
  action,
  className,
}: {
  title: string;
  body?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400" aria-hidden>
        {icon ?? <Inbox className="h-5 w-5" />}
      </span>
      <p className="mt-3 text-sm font-medium text-slate-200">{title}</p>
      {body && <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: ApiError | Error | null;
  onRetry?: () => void;
  className?: string;
}) {
  const network = !!(error && "network" in error && (error as ApiError).network);
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border px-6 py-10 text-center",
        network ? "border-cyan-400/20 bg-cyan-400/[0.04]" : "border-rose-400/20 bg-rose-400/[0.04]",
        className,
      )}
    >
      <span
        className={cn(
          "grid h-11 w-11 place-items-center rounded-xl border",
          network ? "border-cyan-400/25 text-cyan-300" : "border-rose-400/25 text-rose-300",
        )}
        aria-hidden
      >
        {network ? <CloudOff className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
      </span>
      <p className="mt-3 text-sm font-medium text-slate-100">
        {network ? "Waking up the server…" : "Something didn't load"}
      </p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">{error?.message}</p>
      {onRetry && (
        <Button className="mt-4" size="sm" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" aria-hidden /> Retry
        </Button>
      )}
    </div>
  );
}

/** Small inline hint shown while a slow (cold-start) request is pending. */
export function SlowHint({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-cyan-200/80">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300" aria-hidden />
      Waking up the server — the first request after a quiet period can take a few seconds.
    </p>
  );
}

export function InlineError({ message, className }: { message: string | null; className?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] px-3 py-2.5 text-sm text-rose-100",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
