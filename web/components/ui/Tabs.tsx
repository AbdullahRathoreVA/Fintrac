"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "./cn";

export interface TabItem<V extends string> {
  value: V;
  label: ReactNode;
  count?: number | null;
}

/** Accessible segmented tabs with arrow-key navigation. */
export function Tabs<V extends string>({
  items,
  value,
  onChange,
  label,
  className,
  size = "md",
}: {
  items: TabItem<V>[];
  value: V;
  onChange: (v: V) => void;
  label: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % items.length;
    if (e.key === "ArrowLeft") next = (i - 1 + items.length) % items.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      refs.current[next]?.focus();
      onChange(items[next].value);
    }
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "scrollbar-thin inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/10 bg-ink-900/70 p-1",
        className,
      )}
    >
      {items.map((it, i) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(it.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-lg font-medium transition-colors",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              active ? "bg-white/[0.1] text-white shadow-sm" : "text-slate-400 hover:text-slate-200",
            )}
          >
            {it.label}
            {it.count !== undefined && it.count !== null && (
              <span
                className={cn(
                  "rounded-md px-1.5 text-[0.68rem] tabular-nums",
                  active ? "bg-cyan-400/20 text-cyan-100" : "bg-white/[0.06] text-slate-400",
                )}
              >
                {it.count.toLocaleString("en-US")}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
