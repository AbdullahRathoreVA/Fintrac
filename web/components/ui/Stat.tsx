import type { ReactNode } from "react";
import { cn } from "./cn";
import { Card } from "./Card";

export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "cyan",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "cyan" | "violet" | "rose" | "amber" | "emerald";
  className?: string;
}) {
  const ring: Record<string, string> = {
    cyan: "text-cyan-300 bg-cyan-400/10 border-cyan-400/20",
    violet: "text-violet-300 bg-violet-400/10 border-violet-400/20",
    rose: "text-rose-300 bg-rose-400/10 border-rose-400/20",
    amber: "text-amber-300 bg-amber-400/10 border-amber-400/20",
    emerald: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20",
  };
  return (
    <Card className={cn("relative overflow-hidden p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-slate-400">{label}</p>
        {icon && (
          <span className={cn("grid h-8 w-8 place-items-center rounded-lg border", ring[tone])} aria-hidden>
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[1.7rem]">{value}</div>
      {hint && <div className="mt-1.5 text-xs text-slate-400">{hint}</div>}
    </Card>
  );
}
