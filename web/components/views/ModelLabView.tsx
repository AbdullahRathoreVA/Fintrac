"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, BarChart3, Gauge, Layers, Link2, ShieldAlert, Sigma, Timer, Trophy } from "lucide-react";
import { useApi } from "@/lib/hooks";
import type { ModelResponse } from "@/lib/types";
import { formatDate, formatInt, formatNum, formatPct, humanize } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ErrorState, Skeleton, SlowHint } from "@/components/ui/States";
import { Table, Td, Th } from "@/components/ui/Table";
import { Tabs } from "@/components/ui/Tabs";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { cn } from "@/components/ui/cn";

const MODEL_COLORS = ["#22d3ee", "#8b7cf6", "#fbbf24", "#fb7185", "#34d399"];

function colorFor(name: string, names: string[]) {
  if (name.startsWith("XGBoost")) return "#22d3ee";
  if (name.startsWith("Random Forest")) return "#8b7cf6";
  if (name.startsWith("Logistic")) return "#fbbf24";
  if (name.startsWith("Isolation")) return "#fb7185";
  return MODEL_COLORS[names.indexOf(name) % MODEL_COLORS.length];
}

const LATENCY_LABELS: Record<string, string> = {
  engine_score_single: "Score one transaction (FinTrac engine)",
  engine_treeshap_single: "Explain one transaction (TreeSHAP)",
  engine_iforest_single: "Anomaly check, one transaction",
  xgboost_library_single: "XGBoost library, one transaction",
  xgboost_library_batch_1000_per_txn: "XGBoost library, batch of 1,000 (per transaction)",
};

function fmtMs(v: number) {
  if (v < 0.01) return `${(v * 1000).toFixed(2)} µs`;
  if (v < 1) return `${v.toFixed(3)} ms`;
  return `${v.toFixed(1)} ms`;
}

function MiniStat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-950/40 p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className={cn("mt-1 font-mono text-2xl font-semibold tabular-nums text-white", accent)}>{value}</p>
      {hint && <p className="mt-1 text-[0.7rem] leading-snug text-slate-500">{hint}</p>}
    </div>
  );
}

export function ModelLabView() {
  const q = useApi<ModelResponse>("/model");
  const [capacity, setCapacity] = useState<string>("");
  const d = q.data;

  const names = useMemo(() => (d ? Object.keys(d.metrics.models) : []), [d]);
  const best = useMemo(() => {
    if (!d) return "";
    return names.reduce((a, b) => (d.metrics.models[b].pr_auc > (d.metrics.models[a]?.pr_auc ?? -1) ? b : a), names[0]);
  }, [d, names]);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!d) {
    return (
      <>
        <PageHeader title="Model lab" description="Loading evaluation results…" />
        <SlowHint show={q.slow} />
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-72 p-5">
              <Skeleton className="h-full" />
            </Card>
          ))}
        </div>
      </>
    );
  }

  const m = d.metrics;
  const workload = [...m.workload].sort((a, b) => a.capacity_per_day - b.capacity_per_day);
  const cap = capacity || String(workload.find((w) => Math.abs(w.threshold - (m.models[best]?.at_capacity.threshold ?? -1)) < 1e-9)?.capacity_per_day ?? workload[0]?.capacity_per_day ?? "");
  const wp = workload.find((w) => String(w.capacity_per_day) === cap) ?? workload[0];
  const operating = workload.find((w) => Math.abs(w.threshold - (m.models[best]?.at_capacity.threshold ?? -1)) < 1e-9);

  const prSeries = Object.entries(d.curves.pr).map(([name, pts]) => ({
    name,
    data: [...pts].map(([recall, precision]) => ({ recall, precision })).sort((a, b) => a.recall - b.recall),
  }));
  const calSeries = Object.entries(d.curves.calibration).map(([name, pts]) => ({
    name,
    data: pts.map(([pred, observed]) => ({ pred, observed })),
  }));
  const calMax = Math.max(0.01, ...calSeries.flatMap((s) => s.data.map((p) => Math.max(p.pred, p.observed))));

  const leak = m.leakage;
  const leakRows = [
    { name: "Temporal split (used)", v: leak.temporal_split_pr_auc, color: "#22d3ee" },
    { name: "Random split", v: leak.random_split_pr_auc, color: "#8b7cf6" },
    { name: "Customer-disjoint split", v: leak.customer_disjoint_split_pr_auc, color: "#34d399" },
    { name: "With leaky feature", v: leak.with_leaky_customer_fraud_rate_pr_auc, color: "#fb7185" },
  ];

  const recall = Object.entries(m.recall_by_scenario).map(([k, v]) => ({ name: humanize(k), v, n: m.dataset.by_scenario[k] }));
  const importance = m.global_importance.map((g) => ({ name: g.label, v: g.mean_abs_shap }));
  const linkWeights = [...d.links.weights].sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef)).slice(0, 10).map((w) => ({ name: humanize(w.feature), v: w.coef }));

  return (
    <>
      <PageHeader
        title="Model lab"
        description={`How well the models find suspicious activity on held-out data, and what that costs in analyst workload. Model version ${d.version}, trained ${formatDate(d.trained_at)}.`}
        eyebrow={<Badge tone="violet">Evaluated on synthetic data · {m.dataset.name}</Badge>}
      />

      {/* Comparison */}
      <Card>
        <CardHeader
          title="Model comparison"
          subtitle={`Held-out test period (days ${m.split.test_days[0]}–${m.split.test_days[1]}) · ${formatInt(m.split.rows.test)} transactions, ${formatInt(m.split.fraud.test)} labelled fraud. Operating-point metrics use each model's alert threshold${operating ? ` for about ${operating.capacity_per_day} alerts per day` : ""}.`}
          icon={<Trophy className="h-4 w-4" />}
        />
        <Table className="mt-3">
          <caption className="sr-only">Comparison of fraud models on the test set</caption>
          <thead>
            <tr>
              <Th>Model</Th>
              <Th className="text-right">PR-AUC</Th>
              <Th className="text-right">ROC-AUC</Th>
              <Th className="text-right">Precision</Th>
              <Th className="text-right">Recall</Th>
              <Th className="text-right">F1</Th>
              <Th className="text-right">FPR</Th>
              <Th className="text-right">Alerts/day</Th>
              <Th className="text-right">ECE raw → calibrated</Th>
              <Th className="text-right">Brier</Th>
            </tr>
          </thead>
          <tbody>
            {names.map((n) => {
              const r = m.models[n];
              const c = r.at_capacity;
              const top = n === best;
              return (
                <tr key={n} className={cn(top && "bg-cyan-300/[0.05]")}>
                  <Td>
                    <span className="flex items-center gap-2 whitespace-nowrap font-medium text-white">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorFor(n, names) }} aria-hidden />
                      {n}
                      {top && <Badge tone="cyan">{n.startsWith("XGBoost") ? "In use · best PR-AUC" : "Best PR-AUC"}</Badge>}
                    </span>
                  </Td>
                  <Td className="text-right font-mono tabular-nums">{formatNum(r.pr_auc, 3)}</Td>
                  <Td className="text-right font-mono tabular-nums">{formatNum(r.roc_auc, 4)}</Td>
                  <Td className="text-right font-mono tabular-nums">{formatPct(c.precision)}</Td>
                  <Td className="text-right font-mono tabular-nums">{formatPct(c.recall)}</Td>
                  <Td className="text-right font-mono tabular-nums">{formatNum(c.f1, 3)}</Td>
                  <Td className="text-right font-mono tabular-nums">{formatPct(c.fpr, 2)}</Td>
                  <Td className="text-right font-mono tabular-nums">{c.alerts_per_day.toFixed(1)}</Td>
                  <Td className="whitespace-nowrap text-right font-mono text-xs tabular-nums">
                    {r.ece_raw === null ? "—" : formatPct(r.ece_raw, 3)} → {formatPct(r.ece_calibrated, 4)}
                  </Td>
                  <Td className="text-right font-mono text-xs tabular-nums">{formatNum(r.brier_calibrated, 5)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <p className="px-5 py-4 text-xs leading-relaxed text-slate-500">
          PR-AUC is the headline metric because fraud is rare ({formatPct(m.dataset.fraud_rate, 2)} of transactions); ROC-AUC looks
          high for almost any model under this imbalance. Class weighting: scale_pos_weight {formatNum(m.class_weighting.scale_pos_weight, 2)} ({m.class_weighting.note}).
        </p>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Precision–recall curves" subtitle="Higher and further right is better" icon={<Activity className="h-4 w-4" />} />
          <div className="h-80 px-2 pb-3 pt-3" role="img" aria-label="Precision-recall curves for each model">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
                <CartesianGrid />
                <XAxis dataKey="recall" type="number" domain={[0, 1]} tickCount={6} tickLine={false} axisLine={false} label={{ value: "Recall", position: "insideBottom", offset: -4, fill: "#94a3b8", fontSize: 11 }} />
                <YAxis dataKey="precision" type="number" domain={[0, 1]} tickCount={6} tickLine={false} axisLine={false} width={36} label={{ value: "Precision", angle: -90, position: "insideLeft", offset: 12, fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip content={<ChartTooltip formatValue={(v) => v.toFixed(3)} formatLabel={(l) => `Recall ${Number(l).toFixed(3)}`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                {prSeries.map((s) => (
                  <Line key={s.name} data={s.data} dataKey="precision" name={s.name} stroke={colorFor(s.name, names)} strokeWidth={s.name === best ? 2.5 : 1.5} dot={false} isAnimationActive={false} type="linear" />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Calibration" subtitle="Predicted probability vs. observed fraud rate; the dashed diagonal is perfect calibration" icon={<Sigma className="h-4 w-4" />} />
          <div className="h-80 px-2 pb-3 pt-3" role="img" aria-label="Calibration chart comparing raw and calibrated probabilities">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
                <CartesianGrid />
                <XAxis dataKey="pred" type="number" domain={[0, calMax]} tickFormatter={(v: number) => v.toFixed(2)} tickLine={false} axisLine={false} label={{ value: "Predicted", position: "insideBottom", offset: -4, fill: "#94a3b8", fontSize: 11 }} />
                <YAxis dataKey="observed" type="number" domain={[0, calMax]} tickFormatter={(v: number) => v.toFixed(2)} tickLine={false} axisLine={false} width={40} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: calMax, y: calMax }]} stroke="rgb(255 255 255 / 0.35)" strokeDasharray="4 4" />
                <Tooltip content={<ChartTooltip formatValue={(v) => v.toFixed(4)} formatLabel={(l) => `Predicted ${Number(l).toFixed(4)}`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                {calSeries.map((s) => {
                  const base = s.name.replace(/\s*\((raw|calibrated)\)\s*$/i, "");
                  const raw = /\(raw\)/i.test(s.name);
                  return (
                    <Line
                      key={s.name}
                      data={s.data}
                      dataKey="observed"
                      name={s.name}
                      stroke={colorFor(base, names)}
                      strokeDasharray={raw ? "5 4" : undefined}
                      strokeOpacity={raw ? 0.6 : 1}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="px-5 pb-4 text-xs leading-relaxed text-slate-500">
            Calibration makes the probability shown on each alert mean what it says. Expected calibration error (ECE) for each model is
            listed in the comparison table.
          </p>
        </Card>
      </div>

      {/* Workload */}
      <Card className="mt-4">
        <CardHeader
          title="Workload trade-off"
          subtitle="Pick how many alerts the team can review per day. The threshold moves, and so do precision and recall."
          icon={<Gauge className="h-4 w-4" />}
          action={
            <Tabs
              label="Analyst capacity per day"
              value={cap}
              onChange={setCapacity}
              size="sm"
              items={workload.map((w) => ({ value: String(w.capacity_per_day), label: `${w.capacity_per_day}/day` }))}
            />
          }
        />
        {wp && (
          <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Precision" value={formatPct(wp.precision)} hint={`${formatInt(wp.tp)} of ${formatInt(wp.tp + wp.fp)} alerts were real fraud`} accent="text-cyan-200" />
            <MiniStat label="Recall" value={formatPct(wp.recall)} hint={`${formatInt(wp.tp)} of ${formatInt(wp.tp + wp.fn)} fraud cases caught`} accent="text-emerald-200" />
            <MiniStat label="Alerts per day" value={wp.alerts_per_day.toFixed(1)} hint={`Threshold ${formatNum(wp.threshold, 4)} on the model score`} />
            <MiniStat label="False-positive rate" value={formatPct(wp.fpr, 2)} hint={`${formatInt(wp.fp)} of ${formatInt(wp.fp + wp.tn)} legitimate transactions flagged`} accent="text-rose-200" />
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recall by fraud typology" subtitle="Share of each scenario's test cases that were caught" icon={<Layers className="h-4 w-4" />} />
          <div className="h-64 px-2 pb-3 pt-3" role="img" aria-label="Bar chart of recall by fraud typology">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recall} layout="vertical" margin={{ left: 8, right: 30, top: 4, bottom: 4 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" domain={[0, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatPct(v)} />} />
                <Bar dataKey="v" name="Recall" radius={[0, 6, 6, 0]} barSize={16} fill="#34d399" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Leakage study" subtitle="PR-AUC under different ways of splitting the data" icon={<ShieldAlert className="h-4 w-4" />} />
          <div className="h-52 px-2 pt-3" role="img" aria-label="Bar chart comparing PR-AUC across data splits and with a leaky feature">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leakRows} layout="vertical" margin={{ left: 8, right: 30, top: 4, bottom: 4 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" domain={[0, 1]} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatValue={(v) => v.toFixed(3)} />} />
                <Bar dataKey="v" name="PR-AUC" radius={[0, 6, 6, 0]} barSize={16}>
                  {leakRows.map((r) => (
                    <Cell key={r.name} fill={r.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="px-5 pb-5 text-xs leading-relaxed text-slate-400">
            Adding each customer&apos;s historical fraud rate — information that would not be known at scoring time — lifts PR-AUC to{" "}
            {formatNum(leak.with_leaky_customer_fraud_rate_pr_auc, 3)}, so it is excluded. The time-ordered split ({formatNum(leak.temporal_split_pr_auc, 3)})
            and the split with no customer shared between train and test ({formatNum(leak.customer_disjoint_split_pr_auc, 3)}) stay close, which suggests the
            model is learning behaviour rather than memorising customers. Identifier and label columns excluded from features:{" "}
            <span className="font-mono text-slate-300">{leak.excluded_columns.join(", ")}</span>
            {leak.id_or_label_columns_in_features.length === 0 && " — none remain in the feature set."}
          </p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Global feature influence" subtitle="Mean absolute SHAP value across the test set (log-odds)" icon={<BarChart3 className="h-4 w-4" />} />
          <div className="px-2 pb-3 pt-3" style={{ height: importance.length * 30 + 40 }} role="img" aria-label="Bar chart of global feature influence">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={importance} layout="vertical" margin={{ left: 8, right: 30, top: 4, bottom: 4 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={230} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatValue={(v) => v.toFixed(3)} />} />
                <Bar dataKey="v" name="Mean |SHAP|" radius={[0, 6, 6, 0]} barSize={14} fill="#8b7cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Speed" subtitle="Measured scoring latency" icon={<Timer className="h-4 w-4" />} />
          <ul className="space-y-2.5 p-5">
            {Object.entries(m.latency_ms).map(([k, v]) => (
              <li key={k} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-slate-300">{LATENCY_LABELS[k] ?? humanize(k)}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-white">{fmtMs(v)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-white/[0.06] p-5 text-xs leading-relaxed text-slate-400">
            Engine parity: the in-app scoring engine matches the XGBoost library to within{" "}
            <span className="font-mono text-slate-200">{m.engine_parity.max_abs_margin_diff.toExponential(1)}</span> log-odds. Full
            evaluation pipeline runtime: {m.runtime_seconds.toFixed(1)} s.
          </div>
          <div className="border-t border-white/[0.06] p-5 text-xs leading-relaxed text-slate-400">
            Analyst decisions recorded so far: <span className="font-mono text-slate-200">{formatInt(d.analyst_decisions.total)}</span>
            {d.analyst_decisions.total > 0 && (
              <>
                , of which <span className="font-mono text-slate-200">{formatInt(d.analyst_decisions.agree_with_ground_truth)}</span> match the synthetic ground truth.
              </>
            )}
          </div>
        </Card>
      </div>

      {/* Link model */}
      <Card className="mt-4">
        <CardHeader
          title="Scam-link model"
          subtitle={`Logistic regression on ${formatInt(d.links.corpus.urls)} labelled URLs (${formatInt(d.links.corpus.legit)} legitimate, ${formatInt(d.links.corpus.scam)} scam), split ${d.links.corpus.split} — ${formatInt(d.links.corpus.shared_domains_train_test)} domains shared between train and test.`}
          icon={<Link2 className="h-4 w-4" />}
        />
        <div className="grid gap-4 p-5 lg:grid-cols-[1fr_1.2fr]">
          <div className="grid grid-cols-2 gap-3 self-start">
            <MiniStat label="PR-AUC" value={formatNum(d.links.test.pr_auc, 3)} />
            <MiniStat label="ROC-AUC" value={formatNum(d.links.test.roc_auc, 3)} />
            <MiniStat label="Precision" value={formatPct(d.links.test.precision)} />
            <MiniStat label="Recall" value={formatPct(d.links.test.recall)} />
            <MiniStat label="F1" value={formatNum(d.links.test.f1, 3)} />
            <MiniStat label="False-positive rate" value={formatPct(d.links.test.fpr, 2)} />
          </div>
          <div>
            <p className="eyebrow mb-2">Strongest signals (coefficients)</p>
            <div style={{ height: linkWeights.length * 28 + 30 }} role="img" aria-label="Bar chart of the link model's strongest coefficients">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={linkWeights} layout="vertical" margin={{ left: 8, right: 24, top: 4, bottom: 4 }}>
                  <CartesianGrid horizontal={false} />
                  <XAxis type="number" tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} />
                  <ReferenceLine x={0} stroke="rgb(255 255 255 / 0.25)" />
                  <Tooltip content={<ChartTooltip formatValue={(v) => v.toFixed(2)} />} />
                  <Bar dataKey="v" name="Coefficient" barSize={12} radius={4}>
                    {linkWeights.map((w) => (
                      <Cell key={w.name} fill={w.v >= 0 ? "#fb7185" : "#34d399"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-slate-500">Positive coefficients push a link towards “scam”; negative ones towards “legitimate”.</p>
          </div>
        </div>
      </Card>
    </>
  );
}
