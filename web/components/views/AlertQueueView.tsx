"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FlaskConical, MessageSquare, Search, SearchX, UserRound } from "lucide-react";
import { useApi, useDebounced } from "@/lib/hooks";
import type { AlertList, AlertStatus, Band, Dashboard } from "@/lib/types";
import { formatDateTime, formatInt, formatPKR, humanize } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { RiskPill } from "@/components/ui/RiskPill";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Table, Td, Th } from "@/components/ui/Table";
import { EmptyState, ErrorState, Skeleton, SlowHint } from "@/components/ui/States";
import { Button } from "@/components/ui/Button";

type StatusTab = "open" | AlertStatus | "all";
type SortKey = "risk" | "newest" | "amount";
const PAGE = 25;

const STATUS_TABS: { value: StatusTab; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "new", label: "New" },
  { value: "in_review", label: "In review" },
  { value: "escalated", label: "Escalated" },
  { value: "cleared", label: "Cleared" },
  { value: "referred", label: "Referred" },
  { value: "all", label: "All" },
];

function readParams() {
  const p = new URLSearchParams(window.location.search);
  const status = (p.get("status") as StatusTab) || "open";
  const band = (p.get("band") as Band | "") || "";
  const sort = (p.get("sort") as SortKey) || "risk";
  return {
    status: STATUS_TABS.some((t) => t.value === status) ? status : "open",
    band: ["critical", "high", "medium"].includes(band) ? band : "",
    q: p.get("q") ?? "",
    sort: ["risk", "newest", "amount"].includes(sort) ? sort : "risk",
    page: Math.max(0, Number(p.get("page") ?? 0) || 0),
  } as { status: StatusTab; band: Band | ""; q: string; sort: SortKey; page: number };
}

export function AlertQueueView() {
  const router = useRouter();
  const [init] = useState(readParams);
  const [status, setStatus] = useState<StatusTab>(init.status);
  const [band, setBand] = useState<Band | "">(init.band);
  const [query, setQuery] = useState(init.q);
  const [sort, setSort] = useState<SortKey>(init.sort);
  const [page, setPage] = useState(init.page);
  const q = useDebounced(query.trim(), 350);

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (status !== "all") p.set("status", status);
    if (band) p.set("band", band);
    if (q) p.set("q", q);
    p.set("sort", sort);
    p.set("limit", String(PAGE));
    p.set("offset", String(page * PAGE));
    return `/alerts?${p.toString()}`;
  }, [status, band, q, sort, page]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (status !== "open") p.set("status", status);
    if (band) p.set("band", band);
    if (q) p.set("q", q);
    if (sort !== "risk") p.set("sort", sort);
    if (page) p.set("page", String(page));
    const s = p.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [status, band, q, sort, page]);

  const list = useApi<AlertList>(path, { keepPrevious: true });
  const dash = useApi<Dashboard>("/dashboard");

  const counts = useMemo(() => {
    const bs = dash.data?.by_status;
    if (!bs) return {} as Record<StatusTab, number | undefined>;
    return {
      open: bs.new + bs.in_review + bs.escalated,
      new: bs.new,
      in_review: bs.in_review,
      escalated: bs.escalated,
      cleared: bs.cleared,
      referred: bs.referred,
      all: dash.data?.totals.alerts,
    } as Record<StatusTab, number | undefined>;
  }, [dash.data]);

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const items = list.data?.items ?? [];
  const reset = () => setPage(0);

  return (
    <>
      <PageHeader
        title="Alert queue"
        description="Alerts are ranked by model score. Open one to see why it was raised, then record your decision. Nothing here blocks a payment."
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-white/[0.06] p-4 xl:flex-row xl:items-center xl:justify-between">
          <Tabs<StatusTab>
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              reset();
            }}
            items={STATUS_TABS.map((t) => ({ ...t, count: counts[t.value] }))}
            size="sm"
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
              <label htmlFor="q" className="sr-only">
                Search alerts
              </label>
              <input
                id="q"
                type="search"
                className="field pl-9"
                placeholder="Customer, txn, device, payee…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  reset();
                }}
              />
            </div>
            <label htmlFor="band" className="sr-only">
              Risk band
            </label>
            <select
              id="band"
              className="field sm:w-36"
              value={band}
              onChange={(e) => {
                setBand(e.target.value as Band | "");
                reset();
              }}
            >
              <option value="">All bands</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
            </select>
            <label htmlFor="sort" className="sr-only">
              Sort by
            </label>
            <select
              id="sort"
              className="field sm:w-40"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortKey);
                reset();
              }}
            >
              <option value="risk">Highest risk</option>
              <option value="newest">Newest first</option>
              <option value="amount">Largest amount</option>
            </select>
          </div>
        </div>

        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} className="m-4" />
        ) : !list.data && list.loading ? (
          <div className="space-y-2 p-4">
            <SlowHint show={list.slow} />
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title="No alerts match these filters"
            body={q ? `Nothing found for “${q}”. Try a customer ID such as C01353 or a device ID.` : "Try another status or band."}
          />
        ) : (
          <div className={list.loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={list.loading}>
            {/* Desktop table */}
            <div className="hidden md:block">
              <Table>
                <caption className="sr-only">Alerts, {formatInt(total)} matching</caption>
                <thead>
                  <tr>
                    <Th>Risk</Th>
                    <Th>Alert</Th>
                    <Th>Customer</Th>
                    <Th>Transaction</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Status</Th>
                    <Th>Assignee</Th>
                    <Th>Time</Th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((a) => (
                    <tr
                      key={a.id}
                      className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                      onClick={() => router.push(`/app/alerts/${a.id}`)}
                    >
                      <Td>
                        <RiskPill band={a.band} score={a.txn.score} risk={a.txn.risk} />
                      </Td>
                      <Td>
                        <Link
                          href={`/app/alerts/${a.id}`}
                          className="font-medium text-white hover:text-cyan-200"
                          onClick={(e) => e.stopPropagation()}
                        >
                          #{a.id}
                        </Link>
                        <div className="flex items-center gap-1.5 font-mono text-[0.7rem] text-slate-500">
                          {a.txn.id}
                          {a.txn.source === "scenario" && (
                            <Badge tone="violet" className="px-1.5 py-0 font-sans">
                              <FlaskConical className="h-3 w-3" aria-hidden /> Test
                            </Badge>
                          )}
                        </div>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs">{a.txn.customer_id}</span>
                        <div className="text-xs text-slate-500">{a.txn.city}</div>
                      </Td>
                      <Td>
                        {humanize(a.txn.category)}
                        <div className="text-xs text-slate-500">{humanize(a.txn.channel)}</div>
                      </Td>
                      <Td className="text-right font-mono tabular-nums">{formatPKR(a.txn.amount)}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={a.status} />
                          {a.notes > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[0.7rem] text-slate-500" title={`${a.notes} notes`}>
                              <MessageSquare className="h-3 w-3" aria-hidden />
                              {a.notes}
                              <span className="sr-only"> notes</span>
                            </span>
                          )}
                        </div>
                      </Td>
                      <Td className="text-xs text-slate-400">
                        {a.assignee ? (
                          <span className="inline-flex items-center gap-1.5">
                            <UserRound className="h-3.5 w-3.5" aria-hidden /> {a.assignee.name}
                          </span>
                        ) : (
                          <span className="text-slate-600">Unassigned</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-slate-400">{formatDateTime(a.txn.ts)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-white/[0.05] md:hidden">
              {items.map((a) => (
                <li key={a.id}>
                  <Link href={`/app/alerts/${a.id}`} className="block px-4 py-4 hover:bg-white/[0.03]">
                    <div className="flex items-center justify-between gap-3">
                      <RiskPill band={a.band} score={a.txn.score} risk={a.txn.risk} />
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-3">
                      <p className="text-sm text-white">
                        <span className="font-mono text-slate-400">#{a.id}</span> · {humanize(a.txn.category)}
                      </p>
                      <p className="font-mono text-sm tabular-nums text-slate-100">{formatPKR(a.txn.amount)}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {a.txn.customer_id} · {a.txn.city} · {formatDateTime(a.txn.ts)}
                      {a.txn.source === "scenario" && " · Controlled test"}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {list.data && total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3 text-xs text-slate-400 sm:flex-row">
            <p>
              Showing <span className="text-slate-200">{formatInt(page * PAGE + 1)}</span>–
              <span className="text-slate-200">{formatInt(Math.min(total, (page + 1) * PAGE))}</span> of{" "}
              <span className="text-slate-200">{formatInt(total)}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
              </Button>
              <span className="tabular-nums">
                Page {page + 1} / {pages}
              </span>
              <Button size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                Next <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
