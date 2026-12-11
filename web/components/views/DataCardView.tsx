"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertCircle, CalendarRange, Database, FlaskConical, Lock, Scale, Shapes, Split } from "lucide-react";
import { useApi } from "@/lib/hooks";
import type { ModelResponse } from "@/lib/types";
import { formatInt, formatPKR, formatPct, humanize } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ErrorState, Skeleton, SlowHint } from "@/components/ui/States";
import { Table, Td, Th } from "@/components/ui/Table";
import { ChartTooltip } from "@/components/charts/ChartTooltip";

const TYPOLOGY: Record<string, string> = {
  account_takeover:
    "Someone else gets into the account and transacts from a fraud-ring device, often in another city and at night, with a few large purchases or transfers.",
  card_testing: "A run of tiny online charges a couple of minutes apart to check the card works, followed by a large purchase.",
  mule_transfer: "Rapid wallet transfers just under PKR 50,000 to payees that are shared across several victims.",
  social_engineering:
    "The customer is persuaded to pay a new payee from their own phone in their own city — the hardest case, because device and location look normal.",
  merchant_breach: "Card details leaked at an online merchant are reused elsewhere, or cloned cards are used at ATMs in another city at night.",
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-950/40 p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">{value}</p>
    </div>
  );
}

export function DataCardView() {
  const q = useApi<ModelResponse>("/model");
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) {
    return (
      <>
        <PageHeader title="Data card" />
        <SlowHint show={q.slow} />
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-60 p-5">
              <Skeleton className="h-full" />
            </Card>
          ))}
        </div>
      </>
    );
  }

  const ds = q.data.metrics.dataset;
  const sp = q.data.metrics.split;
  const scenarios = Object.entries(ds.by_scenario).sort((a, b) => b[1] - a[1]);
  const channels = Object.entries(ds.fraud_by_channel).map(([k, v]) => ({ name: humanize(k), v }));
  const missing = Object.entries(ds.missing_values).filter(([, v]) => v > 0);

  return (
    <>
      <PageHeader
        title="Data card"
        eyebrow={<Badge tone="violet">Synthetic dataset</Badge>}
        description={`${ds.name}: where the data comes from, what it contains, how it was split and what it cannot tell you.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Transactions" value={formatInt(ds.rows)} />
        <Fact label="Customers" value={formatInt(ds.customers)} />
        <Fact label="Merchants" value={formatInt(ds.merchants)} />
        <Fact label="Devices" value={formatInt(ds.devices)} />
        <Fact label="Simulated days" value={formatInt(ds.days)} />
        <Fact label="Fraud transactions" value={formatInt(ds.fraud)} />
        <Fact label="Fraud rate" value={formatPct(ds.fraud_rate, 3)} />
        <Fact label="Legitimate per fraud" value={`${ds.imbalance_ratio.toFixed(0)} : 1`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Provenance" icon={<FlaskConical className="h-4 w-4" />} />
          <div className="space-y-3 p-5 text-sm leading-relaxed text-slate-300">
            <p>
              The data is <strong className="font-semibold text-white">entirely synthetic</strong>, produced by a transaction simulator written for
              this project. No real person, account, card, bank, merchant or device is represented, and no real transaction data was used to build
              the simulator.
            </p>
            <p>
              Each simulated customer has a home city, one or two devices, regular payees, preferred categories and a usual time of day. Legitimate
              surprises — travel, a new phone, a shared household phone, an occasional large purchase, a first payment to someone new — are built in
              on purpose, so the model cannot simply flag anything unusual.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Why synthetic?" icon={<Lock className="h-4 w-4" />} />
          <div className="space-y-3 p-5 text-sm leading-relaxed text-slate-300">
            <p>
              Real labelled fraud data is protected by privacy law and banking secrecy and is rarely available to students. A transparent simulator
              gives every alert a known ground truth, makes every experiment reproducible, and carries no privacy risk.
            </p>
            <p className="text-slate-400">
              The trade-off: results show the method works on realistic patterns, not how it would perform at a particular bank.
            </p>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Five fraud typologies" subtitle="Fraud transactions in the full dataset, by scenario" icon={<Shapes className="h-4 w-4" />} />
        <Table className="mt-3">
          <caption className="sr-only">Fraud typologies and their transaction counts</caption>
          <thead>
            <tr>
              <Th>Typology</Th>
              <Th>Pattern</Th>
              <Th className="text-right">Fraud transactions</Th>
              <Th className="text-right">Share</Th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map(([k, n]) => (
              <tr key={k}>
                <Td className="whitespace-nowrap font-medium text-white">{humanize(k)}</Td>
                <Td className="min-w-[260px] text-xs leading-relaxed text-slate-400">{TYPOLOGY[k] ?? "—"}</Td>
                <Td className="text-right font-mono tabular-nums">{formatInt(n)}</Td>
                <Td className="text-right font-mono tabular-nums text-slate-400">{ds.fraud ? formatPct(n / ds.fraud) : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Class imbalance & amounts" icon={<Scale className="h-4 w-4" />} />
          <div className="grid grid-cols-2 gap-3 p-5">
            <Fact label="Median legitimate amount" value={formatPKR(ds.amount_pkr.legit_median)} />
            <Fact label="Median fraud amount" value={formatPKR(ds.amount_pkr.fraud_median)} />
          </div>
          <p className="px-5 pb-5 text-xs leading-relaxed text-slate-400">
            With roughly {ds.imbalance_ratio.toFixed(0)} legitimate transactions for every fraud, accuracy is meaningless — a model that flags
            nothing is {formatPct(1 - ds.fraud_rate, 2)} “accurate”. FinTrac reports precision, recall and PR-AUC instead, and weights the rare class
            during training.
          </p>
        </Card>

        <Card>
          <CardHeader title="Fraud rate by channel" subtitle="Share of each channel's transactions that are fraud" icon={<Database className="h-4 w-4" />} />
          <div className="h-56 px-2 pb-4 pt-3" role="img" aria-label="Bar chart of fraud rate by channel">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channels} margin={{ left: 4, right: 16, top: 8, bottom: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v: number) => `${(v * 100).toFixed(1)}%`} tickLine={false} axisLine={false} width={44} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatPct(v, 3)} />} />
                <Bar dataKey="v" name="Fraud rate" fill="#fb7185" radius={[6, 6, 0, 0]} barSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Train / validation / test split"
          subtitle={`Split by time (${sp.scheme}), so the model is always tested on days it has never seen`}
          icon={<Split className="h-4 w-4" />}
        />
        <div className="p-5">
          <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
            {(["train", "validation", "test"] as const).map((k, i) => (
              <span
                key={k}
                className={["bg-cyan-400/80", "bg-violet-400/80", "bg-emerald-400/80"][i]}
                style={{ width: `${(sp.rows[k] / (sp.rows.train + sp.rows.validation + sp.rows.test)) * 100}%` }}
              />
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["train", "Training", sp.train_days, "bg-cyan-400", "Fits the model"],
                ["validation", "Validation", sp.validation_days, "bg-violet-400", "Sets thresholds and calibration"],
                ["test", "Test", sp.test_days, "bg-emerald-400", "All reported metrics"],
              ] as const
            ).map(([k, label, days, color, use]) => (
              <div key={k} className="rounded-xl border border-white/[0.06] bg-ink-950/40 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-white">
                  <span className={`h-2 w-2 rounded-full ${color}`} aria-hidden /> {label}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                  <CalendarRange className="h-3.5 w-3.5" aria-hidden /> Days {days[0]}–{days[1]}
                </p>
                <p className="mt-3 font-mono text-lg tabular-nums text-white">{formatInt(sp.rows[k])}</p>
                <p className="text-xs text-slate-500">
                  transactions · <span className="font-mono text-slate-300">{formatInt(sp.fraud[k])}</span> fraud
                </p>
                <p className="mt-2 text-xs text-slate-400">{use}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-400">
            {formatInt(sp.customers_in_train_and_test)} customers appear in both training and test, as they would in a live system. A split with no
            shared customers is reported in the Model lab&apos;s leakage study.{" "}
            {missing.length === 0 ? "There are no missing values." : `Missing values: ${missing.map(([k, v]) => `${k} (${formatInt(v)})`).join(", ")}.`}
          </p>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Privacy" icon={<Lock className="h-4 w-4" />} />
          <p className="p-5 text-sm leading-relaxed text-slate-300">
            There is no personal data. Customer, merchant, device and payee identifiers are random strings, and no attribute was derived from a real
            person. City names and spending categories are chosen to resemble digital payments in Pakistan; typical amounts are assumptions, not
            figures from any institution.
          </p>
        </Card>
        <Card>
          <CardHeader title="Known limitations" icon={<AlertCircle className="h-4 w-4" />} />
          <ul className="space-y-2 p-5 text-sm leading-relaxed text-slate-300">
            <li>Fraud patterns were designed from public descriptions, so the model partly learns the simulator&apos;s rules. Real fraud is more varied and adapts.</li>
            <li>Amounts, rates and category mixes are assumptions rather than measurements.</li>
            <li>No seasonality such as Eid or salary days, no chargeback delays and no label noise — real fraud is often discovered late, or never.</li>
            <li>
              The test period holds only {formatInt(sp.fraud.test)} fraud transactions, so every metric carries wide uncertainty; social engineering has the
              fewest examples and the weakest conclusions.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}
