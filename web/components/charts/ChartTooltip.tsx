"use client";

import type { ReactNode } from "react";

interface Item {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

/** Shared dark tooltip for recharts. */
export function ChartTooltip({
  active,
  payload,
  label,
  formatValue,
  formatLabel,
}: {
  active?: boolean;
  payload?: Item[];
  label?: string | number;
  formatValue?: (v: number, name: string) => ReactNode;
  formatLabel?: (l: string | number) => ReactNode;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-ink-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      {label !== undefined && label !== "" && (
        <p className="mb-1 font-medium text-slate-200">{formatLabel ? formatLabel(label) : label}</p>
      )}
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center gap-2 text-slate-300">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden />
            <span>{p.name}</span>
            <span className="ml-auto pl-3 font-mono tabular-nums text-white">
              {typeof p.value === "number" && formatValue ? formatValue(p.value, String(p.name)) : String(p.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
