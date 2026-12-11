import { useId } from "react";
import { cn } from "./cn";

export function LogoMark({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const g = `lg-${id}`;
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#8b7cf6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="#0a1120" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" fill="none" stroke={`url(#${g})`} strokeOpacity=".7" strokeWidth="1.5" />
      <path d="M7 21 L12.5 14.5 L17.5 18.5 L24.5 9.5" stroke={`url(#${g})`} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="9.5" r="3" fill="#fb7185" />
      <circle cx="7" cy="21" r="2" fill="#22d3ee" />
      <circle cx="12.5" cy="14.5" r="2" fill="#5fc4f2" />
      <circle cx="17.5" cy="18.5" r="2" fill="#8b7cf6" />
      <path d="M7 25.5h18" stroke="#ffffff" strokeOpacity=".2" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[1.05rem] font-semibold tracking-tight text-white">
        Fin<span className="text-cyan-300">Trac</span>
      </span>
    </span>
  );
}
