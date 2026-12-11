"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import {
  Activity,
  ArrowLeft,
  BrainCircuit,
  CircleDot,
  FlaskConical,
  History,
  Network,
  UserRound,
} from "lucide-react";
import { useApi } from "@/lib/hooks";
import type { AlertDetail, Transaction } from "@/lib/types";
import {
  formatDate,
  formatDateTime,
  formatInt,
  formatNum,
  formatPKR,
  formatProb,
  formatShortDate,
  formatTime,
  humanize,
  ordinal,
  tsValue,
} from "@/lib/format";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge, BandBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, Skeleton, SlowHint } from "@/components/ui/States";
import { Table, Td, Th } from "@/components/ui/Table";
import { bandColor } from "@/components/ui/RiskPill";
import { ButtonLink } from "@/components/ui/Button";
import { Disclaimer, ExplanationChart } from "@/components/console/ExplanationChart";
import { WorkflowPanel } from "@/components/console/alert/WorkflowPanel";
import { NotesPanel } from "@/components/console/alert/NotesPanel";
import { cn } from "@/components/ui/cn";

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-950/40 p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">{value}</p>
      <p className="mt-1 text-[0.7rem] leading-snug text-slate-500">{hint}</p>
    </div>
  );
}

function DetailSkeleton({ slow }: { slow: boolean }) {
  return (
    <div className="space-y-4">
      <SlowHint show={slow} />
      <Card className="p-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="h-96 p-5 lg:col-span-2">
          <Skeleton className="h-full" />
        </Card>
        <Card className="h-96 p-5">
          <Skeleton className="h-full" />
        </Card>
      </div>
    </div>
  );
}

function ActivityChart({ timeline, alertTxn }: { timeline: Transaction[]; alertTxn: string }) {
  const pts = timeline.map((t) => ({ x: tsValue(t.ts), y: t.amount, ts: t.ts, id: t.id }));
  const others = pts.filter((p) => p.id !== alertTxn);
  const focus = pts.filter((p) => p.id === alertTxn);
  return (
    <div className="h-48" role="img" aria-label="Scatter chart of this customer's transaction amounts over time, with the alerted transaction highlighted">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ left: 0, right: 16, top: 10, bottom: 0 }}>
          <CartesianGrid />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v: number) => {
              const d = new Date(v);
              return `${d.getUTCDate()}/${d.getUTCMonth() + 1} ${String(d.getUTCHours()).padStart(2, "0")}h`;
            }}
            tickLine={false}
            axisLine={false}
            minTickGap={30}
            name="Time"
          />
          <YAxis
            dataKey="y"
            type="number"
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
            tickLine={false}
            axisLine={false}
            width={40}
            name="Amount"
          />
          <ZAxis range={[60, 60]} />
          <Tooltip
            cursor={{ strokeDasharray: "3 3", stroke: "rgb(255 255 255 / 0.2)" }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as { ts: string; y: number; id: string } | undefined;
              if (!active || !p) return null;
              return (
                <div className="rounded-xl border border-white/10 bg-ink-900/95 px-3 py-2 text-xs shadow-xl">
                  <p className="font-mono text-slate-400">{p.id}</p>
                  <p className="text-slate-200">{formatDateTime(p.ts)}</p>
                  <p className="font-mono text-white">{formatPKR(p.y)}</p>
                </div>
              );
            }}
          />
          <Scatter name="Other transactions" data={others} fill="#22d3ee" fillOpacity={0.55} />
          <Scatter name="Alerted transaction" data={focus} fill="#fb7185" shape="diamond" />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AlertDetailView({ id }: { id: string }) {
  const valid = /^\d+$/.test(id);
  const q = useApi<AlertDetail>(valid ? `/alerts/${id}` : null);
  const d = q.data;

  const newDevice = useMemo(
    () => (d ? !d.customer.known_devices.includes(d.alert.txn.device_id) : false),
    [d],
  );
  const newCity = useMemo(() => (d ? !d.customer.known_cities.includes(d.alert.txn.city) : false), [d]);

  const back = (
    <Link href="/app/alerts" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-sm text-slate-400 hover:text-white">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Alert queue
    </Link>
  );

  if (!valid || q.error?.status === 404) {
    return (
      <>
        {back}
        <Card>
          <EmptyState
            title="Alert not found"
            body="This alert doesn't exist. It may have been entered incorrectly."
            action={
              <ButtonLink href="/app/alerts" size="sm">
                Back to queue
              </ButtonLink>
            }
          />
        </Card>
      </>
    );
  }
  if (q.error) {
    return (
      <>
        {back}
        <ErrorState error={q.error} onRetry={q.reload} />
      </>
    );
  }
  if (!d) {
    return (
      <>
        {back}
        <DetailSkeleton slow={q.slow} />
      </>
    );
  }

  const a = d.alert;
  const t = a.txn;
  const s = d.scores;

  return (
    <>
      {back}

      {/* Header */}
      <Card className="relative overflow-hidden p-5 sm:p-6">
        <div
          className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full blur-3xl"
          style={{ background: `${bandColor(s.band ?? a.band)}22` }}
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <BandBadge band={a.band} />
              <StatusBadge status={a.status} label={a.status_label} />
              {t.source === "scenario" && (
                <Badge tone="violet">
                  <FlaskConical className="h-3 w-3" aria-hidden /> Controlled test transaction
                </Badge>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Alert #{a.id} <span className="font-normal text-slate-400">· {humanize(t.category)}</span>
            </h1>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-400">
              <span className="font-mono text-slate-200">{formatPKR(t.amount)}</span>
              <span>Customer <span className="font-mono text-slate-200">{t.customer_id}</span></span>
              <span>{humanize(t.channel)}</span>
              <span>{t.city}</span>
              <span>{formatDateTime(t.ts)}</span>
              <span className="font-mono text-slate-500">{t.id}</span>
            </p>
          </div>
        </div>
        <div className="relative mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Calibrated probability" value={formatProb(s.risk)} hint="Estimated chance this transaction is fraud, calibrated on held-out data" />
          <Metric label="Raw model score" value={formatNum(s.score, 4)} hint="Gradient-boosted model output before calibration" />
          <Metric label="Anomaly percentile" value={ordinal(s.anomaly_pct)} hint="How unusual vs. all transactions (unsupervised check)" />
          <Metric label="Baseline (logistic regression)" value={formatProb(s.baseline_lr)} hint="A simpler model's view, for comparison" />
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Explanation */}
          <Card>
            <CardHeader
              title="Why this alert was raised"
              subtitle="Factors that moved the model's score for this transaction"
              icon={<BrainCircuit className="h-4 w-4" />}
            />
            <div className="space-y-4 p-5">
              <Disclaimer text={d.explanation.disclaimer} />
              {d.explanation.factors.length ? (
                <ExplanationChart explanation={d.explanation} />
              ) : (
                <EmptyState title="No explanation available" />
              )}
              {d.explanation.baseline_factors.length > 0 && (
                <details className="group rounded-xl border border-white/[0.06] bg-white/[0.015] p-4">
                  <summary className="cursor-pointer list-none text-sm font-medium text-slate-200 marker:hidden">
                    <span className="inline-flex items-center gap-2">
                      <CircleDot className="h-3.5 w-3.5 text-violet-300" aria-hidden />
                      How the baseline model saw it
                      <span className="text-xs font-normal text-slate-500 group-open:hidden">(show)</span>
                    </span>
                  </summary>
                  <ul className="mt-3 space-y-1.5">
                    {d.explanation.baseline_factors.map((f) => (
                      <li key={f.feature} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-300">{f.label}</span>
                        <span className={cn("font-mono text-xs tabular-nums", f.impact >= 0 ? "text-rose-300" : "text-emerald-300")}>
                          {f.impact >= 0 ? "+" : ""}
                          {f.impact.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-slate-500">Logistic-regression contributions in log-odds. Agreement between the two models adds confidence; disagreement is worth a closer look.</p>
                </details>
              )}
            </div>
          </Card>

          {/* Timeline */}
          <Card>
            <CardHeader
              title="Customer activity around this alert"
              subtitle={`${d.timeline.length} transactions within three days either side`}
              icon={<Activity className="h-4 w-4" />}
            />
            <div className="px-3 pt-3">{d.timeline.length > 1 && <ActivityChart timeline={d.timeline} alertTxn={t.id} />}</div>
            {d.timeline.length ? (
              <Table className="mt-2">
                <caption className="sr-only">Customer transactions around the alerted transaction</caption>
                <thead>
                  <tr>
                    <Th>When</Th>
                    <Th>Category</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Device</Th>
                    <Th>City</Th>
                    <Th className="text-right">Calibrated risk</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.timeline.map((x) => {
                    const focus = x.id === t.id;
                    return (
                      <tr key={x.id} className={cn(focus && "bg-rose-400/[0.08]")} aria-current={focus ? "true" : undefined}>
                        <Td className={cn("whitespace-nowrap text-xs", focus ? "border-l-2 border-l-rose-400" : "border-l-2 border-l-transparent")}>
                          <span className="text-slate-300">{formatShortDate(x.ts)}</span>{" "}
                          <span className="font-mono text-slate-400">{formatTime(x.ts)}</span>
                          {focus && <span className="ml-2 text-[0.65rem] font-semibold uppercase tracking-wide text-rose-300">This alert</span>}
                        </Td>
                        <Td className="text-xs">{humanize(x.category)}</Td>
                        <Td className="text-right font-mono text-xs tabular-nums">{formatPKR(x.amount)}</Td>
                        <Td className="font-mono text-xs text-slate-400">{x.device_id}</Td>
                        <Td className="text-xs text-slate-400">{x.city}</Td>
                        <Td className="text-right font-mono text-xs tabular-nums">{formatProb(x.risk)}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No nearby activity" />
            )}
          </Card>

          {/* Related */}
          <Card>
            <CardHeader
              title="Linked activity from other customers"
              subtitle={
                t.payee_id
                  ? `Transactions sharing device ${t.device_id} or payee ${t.payee_id}`
                  : `Transactions sharing device ${t.device_id}`
              }
              icon={<Network className="h-4 w-4" />}
            />
            {d.related.length ? (
              <Table className="mt-3">
                <caption className="sr-only">Other customers&apos; transactions that share this device or payee</caption>
                <thead>
                  <tr>
                    <Th>Shared</Th>
                    <Th>Customer</Th>
                    <Th>When</Th>
                    <Th>Category</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Alert</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.related.map((r) => (
                    <tr key={r.id}>
                      <Td>
                        <Badge tone={r.shared === "device" ? "cyan" : "violet"}>
                          {r.shared === "device" ? `Device ${r.device_id}` : `Payee ${r.payee_id}`}
                        </Badge>
                      </Td>
                      <Td className="font-mono text-xs">{r.customer_id}</Td>
                      <Td className="whitespace-nowrap text-xs text-slate-400">{formatDateTime(r.ts)}</Td>
                      <Td className="text-xs">{humanize(r.category)}</Td>
                      <Td className="text-right font-mono text-xs tabular-nums">{formatPKR(r.amount)}</Td>
                      <Td>
                        {r.alert_id ? (
                          <Link href={`/app/alerts/${r.alert_id}`} className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
                            #{r.alert_id} →
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-600">None</span>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState
                icon={<Network className="h-5 w-5" />}
                title="No shared device or payee"
                body="No other customer used this device or paid this payee in the surrounding period."
              />
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <WorkflowPanel detail={d} onChange={q.setData} />

          <Card>
            <CardHeader title="Customer profile" subtitle="History before this transaction" icon={<UserRound className="h-4 w-4" />} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Customer</dt>
                <dd className="font-mono text-slate-100">{d.customer.id}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Home city</dt>
                <dd className="text-slate-100">{d.customer.home_city}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Account opened</dt>
                <dd className="text-slate-100">{formatDate(d.customer.account_opened)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Prior transactions</dt>
                <dd className="font-mono tabular-nums text-slate-100">{formatInt(d.customer.prior_transactions)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Median amount</dt>
                <dd className="font-mono tabular-nums text-slate-100">{formatPKR(d.customer.median_amount)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">
                  Known devices{" "}
                  {newDevice && <span className="text-rose-300">· {t.device_id} not seen before</span>}
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {d.customer.known_devices.length ? (
                    d.customer.known_devices.map((dev) => (
                      <Badge key={dev} tone={dev === t.device_id ? "cyan" : "neutral"} className="font-mono">
                        {dev}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500">None recorded</span>
                  )}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">
                  Known cities {newCity && <span className="text-rose-300">· {t.city} not seen before</span>}
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {d.customer.known_cities.map((c) => (
                    <Badge key={c} tone={c === t.city ? "cyan" : "neutral"}>
                      {c}
                    </Badge>
                  ))}
                </dd>
              </div>
            </dl>
          </Card>

          <NotesPanel detail={d} onChange={q.setData} />

          <Card>
            <CardHeader title="Audit history" subtitle="Every change to this case" icon={<History className="h-4 w-4" />} />
            <ol className="relative space-y-4 p-5 pl-8">
              <span className="absolute bottom-6 left-[1.4rem] top-6 w-px bg-white/10" aria-hidden />
              {[...d.events].reverse().map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative">
                  <span
                    className={cn(
                      "absolute -left-[0.72rem] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-ink-900",
                      e.action === "created" ? "bg-rose-400" : e.action === "status" ? "bg-cyan-300" : e.action === "assigned" ? "bg-violet-300" : "bg-slate-400",
                    )}
                    aria-hidden
                  />
                  <p className="text-sm text-slate-200">{e.detail}</p>
                  <p className="text-xs text-slate-500">
                    {e.actor} · <time dateTime={e.at}>{formatDateTime(e.at)}</time>
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
