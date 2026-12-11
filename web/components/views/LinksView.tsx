"use client";

import { History, Link2, MessageSquareText, RotateCw, ShieldCheck } from "lucide-react";
import { useApi } from "@/lib/hooks";
import type { LinkHistoryItem } from "@/lib/types";
import { formatDateTime, formatPct } from "@/lib/format";
import { PageHeader } from "@/components/console/ConsoleShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { VerdictBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Button } from "@/components/ui/Button";
import { LinkChecker } from "@/components/links/LinkChecker";

export function LinksView() {
  const history = useApi<LinkHistoryItem[]>("/links/history", { keepPrevious: true });

  return (
    <>
      <PageHeader
        title="Link & message checker"
        description="Check a link or a whole SMS for scam signals: look-alike bank and wallet domains, risky domain endings, shortened links, prize lures and requests for OTPs, PINs or CNIC numbers."
      />

      <Card className="p-5 sm:p-6">
        <LinkChecker onChecked={history.reload} />
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent checks"
            subtitle="Your recent checks"
            icon={<History className="h-4 w-4" />}
            action={
              <Button size="sm" variant="ghost" onClick={history.reload} aria-label="Refresh recent checks">
                <RotateCw className="h-3.5 w-3.5" aria-hidden />
              </Button>
            }
          />
          <div className="p-3">
            {history.error ? (
              <ErrorState error={history.error} onRetry={history.reload} className="m-2" />
            ) : !history.data ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : history.data.length === 0 ? (
              <EmptyState title="No checks yet" body="Checks you run above will appear here." />
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {history.data.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="flex items-start gap-3 px-2 py-3">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-400">
                      {h.kind === "url" ? <Link2 className="h-4 w-4" aria-label="Link" /> : <MessageSquareText className="h-4 w-4" aria-label="Message" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={h.kind === "url" ? "break-all font-mono text-xs text-slate-200" : "line-clamp-2 text-sm text-slate-200"}>{h.input}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(h.at)} · risk {formatPct(h.risk, 0)}
                      </p>
                    </div>
                    <VerdictBadge verdict={h.verdict} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Stay safe" icon={<ShieldCheck className="h-4 w-4" />} />
          <ul className="space-y-3 p-5 text-sm leading-relaxed text-slate-300">
            <li>Banks, wallets and government schemes never ask for your OTP, PIN, password or CNIC by SMS or call.</li>
            <li>Prize, refund or relief-payment messages that ask you to “claim” via a link are a common lure.</li>
            <li>Check the real domain: <span className="font-mono text-xs">jazzcash.com.pk</span> is not the same as a look-alike with one changed letter.</li>
            <li>If unsure, contact the organisation through the number printed on your card or its official app.</li>
          </ul>
          <p className="border-t border-white/[0.06] px-5 py-4 text-xs text-slate-500">
            The checker only analyses the text you paste. It never opens, visits or follows a link.
          </p>
        </Card>
      </div>
    </>
  );
}
