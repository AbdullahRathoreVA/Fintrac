import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { LinkResult, MessageResult, Verdict } from "@/lib/types";
import { VERDICT_LABEL, formatPct } from "@/lib/format";
import { VerdictBadge } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";

const STYLE: Record<Verdict, { ring: string; text: string; icon: typeof ShieldCheck; advice: string }> = {
  dangerous: {
    ring: "border-red-500/35 bg-gradient-to-br from-red-500/[0.14] to-rose-500/[0.03]",
    text: "text-red-200",
    icon: ShieldAlert,
    advice:
      "Do not open it, and never share an OTP, PIN, password or your CNIC. If it claims to be your bank or wallet, contact them through the number on your card or their official app.",
  },
  suspicious: {
    ring: "border-amber-400/35 bg-gradient-to-br from-amber-400/[0.12] to-amber-400/[0.02]",
    text: "text-amber-200",
    icon: ShieldQuestion,
    advice: "Treat it with caution. Check the sender through an official channel before you act on it.",
  },
  likely_safe: {
    ring: "border-emerald-400/30 bg-gradient-to-br from-emerald-400/[0.12] to-emerald-400/[0.02]",
    text: "text-emerald-200",
    icon: ShieldCheck,
    advice: "No warning signs were found. Even so, a real bank will never ask you for your OTP or PIN.",
  },
};

export function RiskMeter({ risk, label = "Scam risk" }: { risk: number; label?: string }) {
  const pct = Math.max(0, Math.min(1, risk));
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono tabular-nums text-slate-200">{formatPct(pct, 0)}</span>
      </div>
      <div
        className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-emerald-400/70 via-amber-400/70 to-red-500/80"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
        aria-label={label}
      >
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink-900 shadow-[0_0_0_4px_rgb(255_255_255/0.08)] transition-[left] duration-500"
          style={{ left: `${pct * 100}%` }}
        />
      </div>
    </div>
  );
}

function VerdictHeader({ verdict, risk, subject }: { verdict: Verdict; risk: number; subject: string }) {
  const s = STYLE[verdict];
  const Icon = s.icon;
  return (
    <div className={cn("rounded-2xl border p-5", s.ring)}>
      <div className="flex items-start gap-4">
        <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-ink-950/40", s.text)}>
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{subject}</p>
          <p className={cn("mt-0.5 text-2xl font-semibold tracking-tight", s.text)}>{VERDICT_LABEL[verdict]}</p>
        </div>
      </div>
      <div className="mt-4">
        <RiskMeter risk={risk} />
      </div>
      <p className="mt-4 text-sm leading-relaxed text-slate-300">{s.advice}</p>
    </div>
  );
}

function Reasons({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <ul className="space-y-1.5">
      {reasons.map((r) => (
        <li key={r} className="flex gap-2 text-sm text-slate-300">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-500" aria-hidden />
          {r}
        </li>
      ))}
    </ul>
  );
}

export function UrlVerdict({ result }: { result: LinkResult }) {
  return (
    <div className="space-y-4">
      <VerdictHeader verdict={result.verdict} risk={result.risk} subject="Link verdict" />
      <div className="glass rounded-2xl p-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-slate-400">Host</dt>
          <dd className="break-all font-mono text-slate-200">{result.host || "—"}</dd>
          <dt className="text-slate-400">Registered domain</dt>
          <dd className="break-all font-mono text-slate-200">{result.domain || "—"}</dd>
        </dl>
        <p className="eyebrow mb-2 mt-4">Why</p>
        <Reasons reasons={result.reasons} />
      </div>
    </div>
  );
}

export function MessageVerdict({ result }: { result: MessageResult }) {
  return (
    <div className="space-y-4">
      <VerdictHeader verdict={result.verdict} risk={result.risk} subject="Message verdict" />
      <div className="glass rounded-2xl p-5">
        <p className="eyebrow mb-3">Scam signals in the text</p>
        {result.signals.length ? (
          <ul className="space-y-2.5">
            {result.signals.map((s) => (
              <li key={s.kind} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-200">{s.label}</span>
                {s.matched.map((m) => (
                  <span key={m} className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[0.7rem] text-slate-300">
                    “{m}”
                  </span>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">No pressure, prize or credential-request wording found.</p>
        )}

        <p className="eyebrow mb-3 mt-5">Links found ({result.links.length})</p>
        {result.links.length ? (
          <ul className="space-y-3">
            {result.links.map((l) => (
              <li key={l.url} className="rounded-xl border border-white/[0.07] bg-ink-950/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="break-all font-mono text-xs text-slate-200">{l.url}</span>
                  <VerdictBadge verdict={l.verdict} />
                </div>
                <div className="mt-2">
                  <Reasons reasons={l.reasons} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">No links in this message.</p>
        )}
      </div>
    </div>
  );
}
