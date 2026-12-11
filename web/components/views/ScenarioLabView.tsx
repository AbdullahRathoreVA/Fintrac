"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Brain,
  CreditCard,
  FlaskConical,
  Info,
  Play,
  ShoppingBasket,
  Smartphone,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { CustomersResponse, ModelResponse, ScoreRequest, ScoreResponse } from "@/lib/types";
import { SCENARIOS, type ScenarioKey, type ScenarioStep } from "@/lib/scenarios";
import { formatDateTime, formatInt, formatNum, formatPKR, formatProb, humanize, ordinal } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, BandBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, InlineError, Skeleton, SlowHint } from "@/components/ui/States";
import { BAND_COLOR, SAFE_COLOR, bandColor } from "@/components/ui/RiskPill";
import { ExplanationChart } from "@/components/console/ExplanationChart";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/components/ui/cn";

const ICONS: Record<ScenarioKey, typeof Play> = {
  normal: ShoppingBasket,
  takeover: Smartphone,
  card_testing: CreditCard,
  mule: Users,
  social: Brain,
};

interface StepResult {
  label: string;
  res: ScoreResponse;
}
interface Run {
  id: number;
  title: string;
  customer: string;
  persisted: boolean;
  steps: StepResult[];
  planned: number;
  error?: string;
}

function ScoreChart({ run, thresholds }: { run: Run; thresholds?: ModelResponse["thresholds"] }) {
  const data = run.steps.map((s, i) => ({
    step: i + 1,
    score: Math.max(s.res.score, 1e-6),
    raw: s.res.score,
    band: s.res.band,
    label: s.label,
  }));
  return (
    <div className="h-64" role="img" aria-label="Line chart of model score at each scenario step, on a log scale, with risk band thresholds">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: 4, right: 24, top: 12, bottom: 4 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="step" tickLine={false} axisLine={false} tickFormatter={(v) => `Step ${v}`} />
          <YAxis
            scale="log"
            domain={[1e-5, 1]}
            ticks={[1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1]}
            tickFormatter={(v: number) => (v >= 0.01 ? String(v) : v.toExponential(0))}
            allowDataOverflow
            tickLine={false}
            axisLine={false}
            width={44}
          />
          {thresholds &&
            (["medium", "high", "critical"] as const).map((b) => (
              <ReferenceLine
                key={b}
                y={thresholds[b]}
                stroke={BAND_COLOR[b]}
                strokeDasharray="4 4"
                strokeOpacity={0.6}
                label={{ value: `${b} ≥ ${formatNum(thresholds[b], 4)}`, position: "insideTopLeft", fill: BAND_COLOR[b], fontSize: 10 }}
              />
            ))}
          <Tooltip
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
              if (!active || !p) return null;
              return (
                <div className="max-w-xs rounded-xl border border-white/10 bg-ink-900/95 px-3 py-2 text-xs shadow-xl">
                  <p className="font-medium text-slate-100">
                    Step {p.step}: {p.label}
                  </p>
                  <p className="mt-1 font-mono text-slate-300">Model score {formatNum(p.raw, 5)}</p>
                  <p className="text-slate-400">{p.band ? `${p.band} band` : "Below alert threshold"}</p>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="score"
            name="Model score"
            stroke="#22d3ee"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; payload?: (typeof data)[number]; index?: number }) => (
              <circle
                key={props.index}
                cx={props.cx}
                cy={props.cy}
                r={6}
                fill={props.payload?.band ? bandColor(props.payload.band) : SAFE_COLOR}
                stroke="#04070e"
                strokeWidth={2}
              />
            )}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function StepCard({ step, index, open }: { step: StepResult; index: number; open: boolean }) {
  const r = step.res;
  return (
    <details open={open} className="group rounded-xl border border-white/[0.07] bg-white/[0.015]">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 p-4 marker:hidden">
        <span
          className="grid h-7 w-7 place-items-center rounded-lg text-xs font-semibold text-ink-950"
          style={{ background: bandColor(r.band) }}
          aria-hidden
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white">{step.label}</p>
          <p className="text-xs text-slate-500">
            {formatPKR(r.transaction.amount)} · {humanize(r.transaction.category)} · device {r.transaction.device_id} · {r.transaction.city} ·{" "}
            {formatDateTime(r.transaction.ts)}
          </p>
        </div>
        <BandBadge band={r.band} />
        <span className="font-mono text-xs tabular-nums text-slate-300" title="Calibrated probability">
          {formatProb(r.risk)}
        </span>
      </summary>
      <div className="border-t border-white/[0.06] p-4">
        <dl className="mb-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Calibrated probability</dt>
            <dd className="font-mono text-sm text-white">{formatProb(r.risk)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Model score</dt>
            <dd className="font-mono text-sm text-white">{formatNum(r.score, 5)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Anomaly percentile</dt>
            <dd className="font-mono text-sm text-white">{ordinal(r.anomaly_pct)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Baseline (LR)</dt>
            <dd className="font-mono text-sm text-white">{formatProb(r.baseline_lr)}</dd>
          </div>
        </dl>
        <ExplanationChart explanation={r.explanation} />
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-mono">{r.transaction.txn_id}</span>
          {r.alert_id ? (
            <Link href={`/app/alerts/${r.alert_id}`} className="inline-flex items-center gap-1 font-medium text-cyan-300 hover:text-cyan-200">
              Open alert #{r.alert_id} <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          ) : (
            <span>{r.band ? "Not saved, so no alert was created." : "Below the alert threshold — no alert."}</span>
          )}
        </div>
      </div>
    </details>
  );
}

export function ScenarioLabView() {
  const toast = useToast();
  const cust = useApi<CustomersResponse>("/customers?limit=40");
  const model = useApi<ModelResponse>("/model");
  const [customerId, setCustomerId] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const customers = useMemo(() => cust.data?.customers ?? [], [cust.data]);
  const customer = customers.find((c) => c.id === customerId) ?? null;

  // custom form state
  const [amount, setAmount] = useState("25000");
  const [category, setCategory] = useState("electronics");
  const [channel, setChannel] = useState("");
  const [device, setDevice] = useState("");
  const [city, setCity] = useState("");
  const [payee, setPayee] = useState("");
  const [gap, setGap] = useState("30");
  const [persist, setPersist] = useState(false);

  useEffect(() => {
    if (!customerId && customers.length) setCustomerId(customers[0].id);
  }, [customers, customerId]);
  useEffect(() => {
    if (customer) {
      setDevice(customer.main_device);
      setCity(customer.home_city);
    }
  }, [customer]);

  const execute = async (title: string, steps: ScenarioStep[], persisted: boolean, key: string) => {
    if (!customer) return;
    const id = Date.now();
    const run: Run = { id, title, customer: customer.id, persisted, steps: [], planned: steps.length };
    setRuns((r) => [run, ...r].slice(0, 6));
    setRunning(key);
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    try {
      for (const s of steps) {
        const body: ScoreRequest = { customer_id: customer.id, persist: persisted, ...s.req };
        const res = await api<ScoreResponse>("/score", { method: "POST", body });
        setRuns((all) => all.map((r) => (r.id === id ? { ...r, steps: [...r.steps, { label: s.label, res }] } : r)));
      }
      toast(`${title}: ${steps.length} step${steps.length > 1 ? "s" : ""} scored.`, "success");
    } catch (e) {
      const msg = errorMessage(e);
      setRuns((all) => all.map((r) => (r.id === id ? { ...r, error: msg } : r)));
      toast(msg, "error");
    } finally {
      setRunning(null);
    }
  };

  const submitCustom = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(amount);
    const mins = Number(gap);
    if (!Number.isFinite(amt) || amt <= 0) return setFormError("Enter an amount greater than zero.");
    if (!Number.isFinite(mins) || mins < 0) return setFormError("Minutes since the previous transaction must be zero or more.");
    const req: ScenarioStep["req"] = {
      amount: amt,
      category,
      channel: channel || undefined,
      device_id: device.trim() || undefined,
      city: city || undefined,
      payee_id: category === "p2p_transfer" && payee.trim() ? payee.trim() : undefined,
      minutes_after_last: mins,
    };
    execute("Custom transaction", [{ label: `Custom ${humanize(category).toLowerCase()}`, req }], persist, "custom");
  };

  const current = runs[0];

  return (
    <>
      <PageHeader
        title="Scenario lab"
        description="Send transactions through the live model and watch how the score and its explanation respond. Preset scenarios are saved as controlled tests so you can investigate the alerts they create."
      />

      <div className="mb-4 flex gap-3 rounded-2xl border border-violet-300/20 bg-violet-300/[0.05] px-4 py-3 text-sm text-violet-50/90">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" aria-hidden />
        <p>
          Scenario transactions are synthetic and clearly labelled <strong className="font-semibold">controlled tests</strong>. They are
          marked with a Test badge in the alert queue and do not change the trained model or its evaluation.
        </p>
      </div>

      {cust.error ? (
        <ErrorState error={cust.error} onRetry={cust.reload} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
          <div className="space-y-4">
            <Card>
              <CardHeader title="1 · Choose a customer" subtitle="Scenarios build on this customer's real history" icon={<Users className="h-4 w-4" />} />
              <div className="space-y-3 p-5">
                {!cust.data ? (
                  <>
                    <SlowHint show={cust.slow} />
                    <Skeleton className="h-10" />
                    <Skeleton className="h-16" />
                  </>
                ) : (
                  <>
                    <label htmlFor="customer" className="label">
                      Customer
                    </label>
                    <select id="customer" className="field" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} · {c.home_city} · {formatInt(c.transactions)} transactions
                        </option>
                      ))}
                    </select>
                    {customer && (
                      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.06] bg-ink-950/40 p-3 text-xs">
                        <div>
                          <dt className="text-slate-500">Home city</dt>
                          <dd className="text-slate-200">{customer.home_city}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Usual device</dt>
                          <dd className="font-mono text-slate-200">{customer.main_device}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Transactions</dt>
                          <dd className="font-mono text-slate-200">{formatInt(customer.transactions)}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Last activity</dt>
                          <dd className="text-slate-200">{formatDateTime(customer.last_ts)}</dd>
                        </div>
                      </dl>
                    )}
                  </>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="2 · Run a scenario" subtitle="Each step is scored in order, a few minutes apart" icon={<Play className="h-4 w-4" />} />
              <ul className="space-y-2 p-5">
                {SCENARIOS.map((s) => {
                  const Icon = ICONS[s.key];
                  const steps = customer ? s.build(customer, cust.data?.cities ?? []) : [];
                  return (
                    <li key={s.key} className="rounded-xl border border-white/[0.07] bg-white/[0.015] p-3">
                      <div className="flex items-start gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-cyan-200">
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white">{s.title}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{s.summary}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={running === s.key ? "primary" : "secondary"}
                          loading={running === s.key}
                          disabled={!customer || !!running}
                          onClick={() => execute(s.title, steps, true, s.key)}
                          aria-label={`Run ${s.title} scenario`}
                        >
                          {running === s.key ? "Running" : "Run"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Card>
              <CardHeader title="Or score a custom transaction" icon={<Wand2 className="h-4 w-4" />} />
              <form onSubmit={submitCustom} className="grid grid-cols-2 gap-3 p-5" noValidate>
                <div>
                  <label htmlFor="c-amount" className="label">
                    Amount (PKR)
                  </label>
                  <input id="c-amount" className="field font-mono" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="c-gap" className="label">
                    Minutes since last
                  </label>
                  <input id="c-gap" className="field font-mono" inputMode="numeric" value={gap} onChange={(e) => setGap(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="c-cat" className="label">
                    Category
                  </label>
                  <select id="c-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {(cust.data?.categories ?? []).map((c) => (
                      <option key={c} value={c}>
                        {humanize(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="c-ch" className="label">
                    Channel
                  </label>
                  <select id="c-ch" className="field" value={channel} onChange={(e) => setChannel(e.target.value)}>
                    <option value="">Usual for category</option>
                    {(cust.data?.channels ?? []).map((c) => (
                      <option key={c} value={c}>
                        {humanize(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="c-dev" className="label">
                    Device ID
                  </label>
                  <input id="c-dev" className="field font-mono" value={device} onChange={(e) => setDevice(e.target.value)} spellCheck={false} />
                </div>
                <div>
                  <label htmlFor="c-city" className="label">
                    City
                  </label>
                  <select id="c-city" className="field" value={city} onChange={(e) => setCity(e.target.value)}>
                    {(cust.data?.cities ?? []).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                {category === "p2p_transfer" && (
                  <div className="col-span-2">
                    <label htmlFor="c-payee" className="label">
                      Payee ID
                    </label>
                    <input id="c-payee" className="field font-mono" value={payee} placeholder="e.g. P-M003" onChange={(e) => setPayee(e.target.value)} spellCheck={false} />
                  </div>
                )}
                <label className="col-span-2 flex items-start gap-2.5 text-xs text-slate-300">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-400" checked={persist} onChange={(e) => setPersist(e.target.checked)} />
                  <span>
                    Save as a controlled test
                    <span className="block text-slate-500">Saved transactions can raise an alert you can open. Unsaved ones are scored only.</span>
                  </span>
                </label>
                <div className="col-span-2">
                  <InlineError message={formError} className="mb-3" />
                  <Button type="submit" variant="primary" className="w-full" loading={running === "custom"} disabled={!customer || !!running}>
                    Score transaction
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <div ref={resultsRef} className="scroll-mt-24 space-y-4">
            {!current ? (
              <Card>
                <EmptyState
                  icon={<FlaskConical className="h-5 w-5" />}
                  title="No scenario run yet"
                  body="Pick a customer and run a scenario. You'll see the score at each step, the risk band it falls in, and the factors behind it."
                />
              </Card>
            ) : (
              <>
                <Card>
                  <CardHeader
                    title={current.title}
                    subtitle={`Customer ${current.customer} · ${current.steps.length} of ${current.planned} steps scored${current.persisted ? " · saved as controlled tests" : " · not saved"}`}
                    action={
                      <Button size="sm" variant="ghost" onClick={() => setRuns([])} aria-label="Clear results">
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear
                      </Button>
                    }
                  />
                  <div className="px-3 pb-4 pt-3">
                    {current.steps.length ? (
                      <ScoreChart run={current} thresholds={model.data?.thresholds} />
                    ) : (
                      <div className="p-2">
                        <Skeleton className="h-64" />
                      </div>
                    )}
                    <p className="mt-1 flex items-center gap-1.5 px-2 text-xs text-slate-500">
                      <Info className="h-3.5 w-3.5" aria-hidden /> Model score on a log scale; dashed lines mark where each risk band begins.
                    </p>
                  </div>
                  {current.error && <InlineError message={current.error} className="mx-5 mb-5" />}
                </Card>

                <div className="space-y-2">
                  {current.steps.map((s, i) => (
                    <StepCard key={s.res.transaction.txn_id} step={s} index={i} open={i === current.steps.length - 1} />
                  ))}
                  {running && current.steps.length < current.planned && !current.error && (
                    <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-400">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" aria-hidden />
                      Scoring step {current.steps.length + 1} of {current.planned}…
                    </div>
                  )}
                </div>

                {runs.length > 1 && (
                  <Card>
                    <CardHeader title="Earlier runs this session" />
                    <ul className="divide-y divide-white/[0.05] p-3">
                      {runs.slice(1).map((r) => {
                        const last = r.steps[r.steps.length - 1]?.res;
                        return (
                          <li key={r.id} className="flex flex-wrap items-center gap-3 px-2 py-2.5 text-sm">
                            <span className="text-slate-200">{r.title}</span>
                            <span className="font-mono text-xs text-slate-500">{r.customer}</span>
                            <span className="ml-auto flex items-center gap-2">
                              {last && <BandBadge band={last.band} />}
                              {last?.alert_id && (
                                <Link href={`/app/alerts/${last.alert_id}`} className="text-xs text-cyan-300 hover:text-cyan-200">
                                  #{last.alert_id}
                                </Link>
                              )}
                              {!r.persisted && <Badge>Not saved</Badge>}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                )}
              </>
            )}
            {model.error && !model.data && (
              <p className={cn("text-xs text-slate-500")}>Band thresholds are unavailable right now, so the chart shows scores without them.</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
