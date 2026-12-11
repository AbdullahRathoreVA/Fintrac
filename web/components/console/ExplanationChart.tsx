import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import type { Explanation } from "@/lib/types";
import { cn } from "@/components/ui/cn";

/** Horizontal diverging bars: factors that raised (right, rose) or lowered (left, emerald) the score. */
export function ExplanationChart({ explanation, compact }: { explanation: Explanation; compact?: boolean }) {
  const factors = explanation.factors;
  const max = Math.max(...factors.map((f) => Math.abs(f.impact)), 0.0001);
  return (
    <div>
      <div className="mb-2 hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4 px-1 text-[0.65rem] font-semibold uppercase tracking-wider text-slate-500 sm:grid">
        <span>Factor · this transaction vs typical</span>
        <span className="grid grid-cols-2">
          <span className="text-left">← Lowers risk</span>
          <span className="text-right">Raises risk →</span>
        </span>
      </div>
      <ul className="space-y-2" aria-label="Factors that moved the model score">
        {factors.map((f) => {
          const raises = f.impact >= 0;
          const w = (Math.abs(f.impact) / max) * 100;
          return (
            <li
              key={f.feature}
              className="grid gap-2 rounded-xl border border-white/[0.05] bg-white/[0.015] p-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] sm:items-center sm:gap-4"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-medium text-slate-100">
                  {raises ? (
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden />
                  )}
                  <span className="truncate">{f.label}</span>
                </p>
                {!compact && (
                  <p className="mt-0.5 pl-5 text-xs text-slate-400">
                    <span className="font-medium text-slate-200">{f.value}</span>
                    <span className="text-slate-500"> · typical </span>
                    {f.typical}
                  </p>
                )}
              </div>
              <div
                className="relative grid h-6 grid-cols-2 items-center"
                role="img"
                aria-label={`${f.label}: ${raises ? "raises" : "lowers"} risk by ${Math.abs(f.impact).toFixed(2)} log-odds`}
              >
                <span className="absolute inset-y-0 left-1/2 w-px bg-white/15" aria-hidden />
                <div className="flex justify-end pr-px">
                  {!raises && (
                    <span
                      className="flex h-4 items-center justify-start rounded-l-md bg-gradient-to-l from-emerald-400/90 to-emerald-400/40 pl-1.5"
                      style={{ width: `${Math.max(w, 6)}%` }}
                    >
                      <span className="font-mono text-[0.62rem] font-semibold text-emerald-950">{f.impact.toFixed(2)}</span>
                    </span>
                  )}
                </div>
                <div className="flex justify-start pl-px">
                  {raises && (
                    <span
                      className="flex h-4 items-center justify-end rounded-r-md bg-gradient-to-r from-rose-400/40 to-rose-400/95 pr-1.5"
                      style={{ width: `${Math.max(w, 6)}%` }}
                    >
                      <span className="font-mono text-[0.62rem] font-semibold text-rose-950">+{f.impact.toFixed(2)}</span>
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {!compact && (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Method: {explanation.method}. Bar length is each factor&apos;s contribution in log-odds, starting from the
          model&apos;s average of {explanation.expected_log_odds.toFixed(3)}.
        </p>
      )}
    </div>
  );
}

export function Disclaimer({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("flex gap-3 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.05] px-4 py-3", className)}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" aria-hidden />
      <p className="text-sm leading-relaxed text-cyan-50/90">{text}</p>
    </div>
  );
}
