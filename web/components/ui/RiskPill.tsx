import type { Band } from "@/lib/types";
import { BAND_LABEL, formatNum, formatProb, scorePosition } from "@/lib/format";
import { cn } from "./cn";

export const BAND_COLOR: Record<Band, string> = {
  critical: "#ef4444",
  high: "#fb7185",
  medium: "#fbbf24",
};
export const SAFE_COLOR = "#34d399";

export function bandColor(band: Band | null | undefined) {
  return band ? BAND_COLOR[band] : SAFE_COLOR;
}

const pill: Record<Band, string> = {
  critical: "bg-red-500/20 text-red-100 ring-red-500/50",
  high: "bg-rose-400/15 text-rose-100 ring-rose-400/40",
  medium: "bg-amber-400/15 text-amber-100 ring-amber-400/40",
};

/** Band pill + mini bar (raw model score, log scale) + calibrated probability. */
export function RiskPill({
  band,
  score,
  risk,
  compact,
  className,
}: {
  band: Band | null;
  score: number | null;
  risk: number | null;
  compact?: boolean;
  className?: string;
}) {
  const color = bandColor(band);
  const pos = scorePosition(score);
  return (
    <div
      className={cn("flex items-center gap-2.5", className)}
      aria-label={`${band ? BAND_LABEL[band] : "Below threshold"} risk; calibrated probability ${formatProb(risk)}; model score ${formatNum(score, 4)}`}
    >
      <span
        className={cn(
          "inline-flex min-w-[4.6rem] items-center justify-center gap-1.5 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ring-1 ring-inset",
          band ? pill[band] : "bg-emerald-400/10 text-emerald-100 ring-emerald-400/40",
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} aria-hidden />
        {band ? BAND_LABEL[band] : "Low"}
      </span>
      {!compact && (
        <span className="flex items-center gap-2" aria-hidden>
          <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.08]">
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ width: `${pos * 100}%`, background: `linear-gradient(90deg, ${color}66, ${color})` }}
            />
          </span>
          <span className="w-12 text-right font-mono text-[0.7rem] tabular-nums text-slate-300">{formatProb(risk)}</span>
        </span>
      )}
    </div>
  );
}
