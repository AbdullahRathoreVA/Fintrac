import type { Band, Verdict } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return intFmt.format(Math.round(n));
}

export function formatPKR(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `PKR ${intFmt.format(Math.round(n))}`;
}

export function formatPKRCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e6) return `PKR ${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `PKR ${(n / 1e3).toFixed(1)}K`;
  return formatPKR(n);
}

/** Probability (0..1) as a percentage, guarding the extremes. */
export function formatProb(p: number | null | undefined, digits = 1): string {
  if (p === null || p === undefined || Number.isNaN(p)) return "—";
  const pct = p * 100;
  const floor = 10 ** -digits;
  if (pct > 0 && pct < floor) return `<${floor.toFixed(digits)}%`;
  if (pct >= 100 - floor / 2) return `>${(100 - floor).toFixed(digits)}%`;
  return `${pct.toFixed(digits)}%`;
}

export function formatPct(p: number | null | undefined, digits = 1): string {
  if (p === null || p === undefined || Number.isNaN(p)) return "—";
  return `${(p * 100).toFixed(digits)}%`;
}

export function formatNum(n: number | null | undefined, digits = 3): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toFixed(digits);
}

/** Percentile (0..100) like "99th". */
export function ordinal(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const v = Math.round(n);
  const s = ["th", "st", "nd", "rd"];
  const m = v % 100;
  return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`;
}

interface Parts {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
}

/** Parse the API's naive ISO timestamps without shifting time zones. */
function parts(iso: string | null | undefined): Parts | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] ? +m[4] : 0, mi: m[5] ? +m[5] : 0 };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDate(iso: string | null | undefined): string {
  const p = parts(iso);
  if (!p) return "—";
  return `${p.d} ${MONTHS[p.mo - 1]} ${p.y}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  const p = parts(iso);
  if (!p) return "—";
  return `${p.d} ${MONTHS[p.mo - 1]}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  const p = parts(iso);
  if (!p) return "—";
  return `${p.d} ${MONTHS[p.mo - 1]} ${p.y}, ${pad(p.h)}:${pad(p.mi)}`;
}

export function formatTime(iso: string | null | undefined): string {
  const p = parts(iso);
  if (!p) return "—";
  return `${pad(p.h)}:${pad(p.mi)}`;
}

/** Milliseconds since epoch, treating the naive timestamp as UTC (for ordering/plotting only). */
export function tsValue(iso: string): number {
  const p = parts(iso);
  if (!p) return 0;
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
}

const LABELS: Record<string, string> = {
  p2p_transfer: "P2P transfer",
  online_marketplace: "Online marketplace",
  mobile_topup: "Mobile top-up",
  atm_cash: "ATM cash",
  crypto_exchange: "Crypto exchange",
  gift_cards: "Gift cards",
  wallet_transfer: "Wallet transfer",
  ecommerce: "E-commerce",
  pos: "Card present (POS)",
  atm: "ATM",
  account_takeover: "Account takeover",
  card_testing: "Card testing",
  mule_transfer: "Mule transfers",
  merchant_breach: "Merchant breach",
  social_engineering: "Social engineering",
};

export function humanize(code: string | null | undefined): string {
  if (!code) return "—";
  if (LABELS[code]) return LABELS[code];
  const s = code.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const BAND_LABEL: Record<Band, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  likely_safe: "Likely safe",
  suspicious: "Suspicious",
  dangerous: "Dangerous",
};

/**
 * Position of a raw model score on a log scale from 0.001 to 1, so that the
 * medium/high/critical thresholds are visibly separated on small bars.
 */
export function scorePosition(score: number | null | undefined): number {
  if (score === null || score === undefined || score <= 0) return 0;
  const v = (Math.log10(score) + 3) / 3;
  return Math.max(0.02, Math.min(1, v));
}
