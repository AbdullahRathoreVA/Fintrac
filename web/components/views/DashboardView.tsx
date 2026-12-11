"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Banknote, Cpu, Siren, TriangleAlert } from "lucide-react";
import { useApi } from "@/lib/hooks";
import type { AlertList, Band, Dashboard } from "@/lib/types";
import { BAND_LABEL, formatDate, formatDateTime, formatInt, formatPKR, formatPKRCompact, formatShortDate, humanize } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { EmptyState, ErrorState, Skeleton, SlowHint } from "@/components/ui/States";
import { RiskPill, BAND_COLOR } from "@/components/ui/RiskPill";
import { Tabs } from "@/components/ui/Tabs";
import { ButtonLink } from "@/components/ui/Button";
import { ChartTooltip } from "@/components/charts/ChartTooltip";

const BANDS: Band[] = ["critical", "high", "medium"];

function KpiSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-4 h-7 w-32" />
          <Skeleton className="mt-3 h-3 w-40" />
        </Card>
      ))}
    </div>
  );
}

export function DashboardView() {
  const dash = useApi<Dashboard>("/dashboard");
  const top = useApi<AlertList>("/alerts?status=open&sort=risk&limit=8");
  const [breakdown, setBreakdown] = useState<"category" | "channel">("category");

  const d = dash.data;

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          d
            ? `Activity from ${formatDate(d.period.start)} to ${formatDate(d.period.end)}. Alerts are prompts for human review, not findings.`
            : "Alerts are prompts for human review, not findings."
        }
        actions={
          <ButtonLink href="/app/alerts" variant="primary" size="sm" className="h-9">
            Open alert queue <ArrowRight className="h-4 w-4" aria-hidden />
          </ButtonLink>
        }
      />

      {dash.error ? (
        <ErrorState error={dash.error} onRetry={dash.reload} />
      ) : !d ? (
        <div className="space-y-4">
          <SlowHint show={dash.slow} />
          <KpiSkeleton />
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="h-80 p-5 lg:col-span-2">
              <Skeleton className="h-full w-full" />
            </Card>
            <Card className="h-80 p-5">
              <Skeleton className="h-full w-full" />
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Open alerts"
              value={formatInt(d.totals.open)}
              hint={`${formatInt(d.totals.alerts)} alerts raised in total`}
              icon={<Siren className="h-4 w-4" />}
              tone="cyan"
            />
            <Stat
              label="Critical (open)"
              value={formatInt(d.by_band.critical)}
              hint="Highest risk band — review these first"
              icon={<TriangleAlert className="h-4 w-4" />}
              tone="rose"
            />
            <Stat
              label="Exposure under review"
              value={<span title={formatPKR(d.exposure_pkr)}>{formatPKRCompact(d.exposure_pkr)}</span>}
              hint={`${formatPKR(d.exposure_pkr)} across open alerts`}
              icon={<Banknote className="h-4 w-4" />}
              tone="amber"
            />
            <Stat
              label="Transactions scored"
              value={formatInt(d.totals.scored)}
              hint={`of ${formatInt(d.totals.transactions)} transactions · ${formatInt(d.totals.customers)} customers`}
              icon={<Cpu className="h-4 w-4" />}
              tone="violet"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Alerts per day" subtitle="Alerts raised each day, by transaction date" />
              <div className="h-72 px-2 pb-4 pt-2" role="img" aria-label={`Area chart of alerts per day over ${d.alerts_per_day.length} days`}>
                {d.alerts_per_day.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={d.alerts_per_day.map(([day, n]) => ({ day, n }))} margin={{ left: 0, right: 16, top: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="apd" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="day" tickFormatter={formatShortDate} tickLine={false} axisLine={false} minTickGap={24} />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                      <Tooltip
                        content={<ChartTooltip formatLabel={(l) => formatDate(String(l))} />}
                        cursor={{ stroke: "rgb(255 255 255 / 0.15)" }}
                      />
                      <Area type="monotone" dataKey="n" name="Alerts" stroke="#22d3ee" strokeWidth={2} fill="url(#apd)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState title="No alerts yet" />
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Open alerts by band" subtitle="Bands are set by model-score thresholds" />
              <div className="flex flex-col items-center gap-4 p-5 pt-2">
                <div className="relative h-44 w-44" role="img" aria-label="Donut chart of open alerts by risk band">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={BANDS.map((b) => ({ name: BAND_LABEL[b], value: d.by_band[b] ?? 0, band: b }))}
                        dataKey="value"
                        innerRadius="68%"
                        outerRadius="100%"
                        paddingAngle={2}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {BANDS.map((b) => (
                          <Cell key={b} fill={BAND_COLOR[b]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                    <div>
                      <p className="text-2xl font-semibold text-white tabular-nums">{formatInt(d.totals.open)}</p>
                      <p className="text-[0.7rem] text-slate-400">open</p>
                    </div>
                  </div>
                </div>
                <ul className="w-full space-y-2">
                  {BANDS.map((b) => {
                    const n = d.by_band[b] ?? 0;
                    const share = d.totals.open ? n / d.totals.open : 0;
                    return (
                      <li key={b} className="flex items-center gap-3 text-sm">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOR[b] }} aria-hidden />
                        <span className="text-slate-300">{BAND_LABEL[b]}</span>
                        <span className="ml-auto font-mono tabular-nums text-white">{formatInt(n)}</span>
                        <span className="w-12 text-right font-mono text-xs tabular-nums text-slate-500">{(share * 100).toFixed(0)}%</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Where open alerts occur"
                subtitle="Count of open alerts"
                action={
                  <Tabs
                    size="sm"
                    label="Breakdown"
                    value={breakdown}
                    onChange={setBreakdown}
                    items={[
                      { value: "category", label: "Category" },
                      { value: "channel", label: "Channel" },
                    ]}
                  />
                }
              />
              {(() => {
                const rows = (breakdown === "category" ? d.by_category : d.by_channel).map(([k, n]) => ({ name: humanize(k), n }));
                if (!rows.length) return <EmptyState title="No open alerts" />;
                return (
                  <div className="px-2 pb-4 pt-2" style={{ height: Math.max(180, rows.length * 34 + 30) }} role="img" aria-label={`Bar chart of open alerts by ${breakdown}`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
                        <CartesianGrid horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="n" name="Open alerts" radius={[0, 6, 6, 0]} fill="#8b7cf6" barSize={16} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()}
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader
                title="Highest-risk open alerts"
                subtitle="Top 8 by model score"
                action={
                  <Link href="/app/alerts" className="rounded-md text-xs font-medium text-cyan-300 hover:text-cyan-200">
                    View all
                  </Link>
                }
              />
              <div className="p-2 pb-3">
                {top.error ? (
                  <ErrorState error={top.error} onRetry={top.reload} className="m-3" />
                ) : !top.data ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : top.data.items.length === 0 ? (
                  <EmptyState title="No open alerts" body="Everything has been reviewed." />
                ) : (
                  <ul className="divide-y divide-white/[0.05]">
                    {top.data.items.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/app/alerts/${a.id}`}
                          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-3 transition hover:bg-white/[0.04]"
                        >
                          <RiskPill band={a.band} score={a.txn.score} risk={a.txn.risk} compact />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-white">
                              <span className="font-mono text-slate-400">#{a.id}</span> · {humanize(a.txn.category)}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {a.txn.customer_id} · {a.txn.city} · {formatDateTime(a.txn.ts)}
                            </p>
                          </div>
                          <span className="font-mono text-sm tabular-nums text-slate-200">{formatPKR(a.txn.amount)}</span>
                          <ArrowRight className="hidden h-4 w-4 text-slate-500 sm:block" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
