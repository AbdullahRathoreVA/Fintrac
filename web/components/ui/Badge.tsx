import type { ReactNode } from "react";
import { cn } from "./cn";
import type { AlertStatus, Band, Verdict } from "@/lib/types";
import { BAND_LABEL, VERDICT_LABEL } from "@/lib/format";

type Tone = "neutral" | "cyan" | "violet" | "safe" | "medium" | "high" | "critical";

const tones: Record<Tone, string> = {
  neutral: "border-white/10 bg-white/[0.05] text-slate-300",
  cyan: "border-cyan-400/25 bg-cyan-400/10 text-cyan-200",
  violet: "border-violet-400/25 bg-violet-400/10 text-violet-200",
  safe: "border-emerald-400/25 bg-emerald-400/10 text-emerald-200",
  medium: "border-amber-400/25 bg-amber-400/10 text-amber-200",
  high: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  critical: "border-red-500/40 bg-red-500/15 text-red-100",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  dot,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.7rem] font-medium leading-5",
        tones[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export const BAND_TONE: Record<Band, Tone> = { critical: "critical", high: "high", medium: "medium" };

export function BandBadge({ band, className }: { band: Band | null | undefined; className?: string }) {
  if (!band) return <Badge tone="safe" dot className={className}>Below alert threshold</Badge>;
  return (
    <Badge tone={BAND_TONE[band]} dot className={className}>
      {BAND_LABEL[band]}
    </Badge>
  );
}

const STATUS_TONE: Record<AlertStatus, Tone> = {
  new: "cyan",
  in_review: "violet",
  escalated: "medium",
  cleared: "safe",
  referred: "high",
};

export function StatusBadge({ status, label }: { status: AlertStatus; label?: string }) {
  const fallback: Record<AlertStatus, string> = {
    new: "New",
    in_review: "In review",
    escalated: "Escalated",
    cleared: "Cleared",
    referred: "Referred",
  };
  return <Badge tone={STATUS_TONE[status]}>{label ?? fallback[status]}</Badge>;
}

const VERDICT_TONE: Record<Verdict, Tone> = { likely_safe: "safe", suspicious: "medium", dangerous: "critical" };

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <Badge tone={VERDICT_TONE[verdict]} dot>
      {VERDICT_LABEL[verdict]}
    </Badge>
  );
}
