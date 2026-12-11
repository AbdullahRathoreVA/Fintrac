"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EyeOff, Link2, MessageSquareText, ScanSearch } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import type { LinkResult, MessageResult } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { InlineError } from "@/components/ui/States";
import { cn } from "@/components/ui/cn";
import { MessageVerdict, UrlVerdict } from "./Verdict";

type Mode = "url" | "message";

export const URL_SAMPLES = [
  { label: "Look-alike JazzCash link", value: "https://jazzcassh.com/verify-account" },
  { label: "Fake Easypaisa reward", value: "http://easypaisa-reward.top/claim" },
  { label: "Shortened link", value: "http://bit.ly/3xYzBank" },
  { label: "Official bank link", value: "https://www.hbl.com/personal/cards" },
];

export const MESSAGE_SAMPLES = [
  {
    label: "BISP 8171 prize SMS",
    value:
      "BISP 8171: Mubarak ho! Aap ki Rs. 25,000 ki imdadi raqam manzoor ho gayi hai. Foran claim karein http://bisp8171-online.xyz/claim aur apna CNIC aur OTP bhejein.",
  },
  {
    label: "Account-block threat",
    value:
      "Dear customer your JazzCash account will be blocked today. Verify now at http://jazzcash-verify.xyz/login and share your MPIN",
  },
  {
    label: "Genuine bank notice",
    value:
      "Assalam o Alaikum, aap ka HBL account statement tayyar hai. Details ke liye https://www.hbl.com/personal visit karein.",
  },
];

export function LinkChecker({
  onChecked,
  className,
  compactSamples,
}: {
  onChecked?: () => void;
  className?: string;
  compactSamples?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("message");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlResult, setUrlResult] = useState<LinkResult | null>(null);
  const [msgResult, setMsgResult] = useState<MessageResult | null>(null);
  const [runId, setRunId] = useState(0);

  const run = async (m: Mode, value: string) => {
    const v = value.trim();
    if (v.length < 3) {
      setError(m === "url" ? "Paste a link to check." : "Paste the message you received.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (m === "url") {
        setUrlResult(await api<LinkResult>("/links/check", { method: "POST", body: { url: v }, auth: false }));
      } else {
        setMsgResult(await api<MessageResult>("/links/message", { method: "POST", body: { text: v }, auth: false }));
      }
      setRunId((n) => n + 1);
      onChecked?.();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(mode, mode === "url" ? url : text);
  };

  const samples = mode === "url" ? URL_SAMPLES : MESSAGE_SAMPLES;
  const result = mode === "url" ? urlResult : msgResult;

  return (
    <div className={cn("grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]", className)}>
      <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Scam link and message checker">
        <Tabs<Mode>
          label="What do you want to check?"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          items={[
            { value: "message", label: <><MessageSquareText className="h-4 w-4" aria-hidden /> SMS / message</> },
            { value: "url", label: <><Link2 className="h-4 w-4" aria-hidden /> Single link</> },
          ]}
        />
        {mode === "url" ? (
          <div>
            <label htmlFor="lc-url" className="label">
              Link
            </label>
            <input
              id="lc-url"
              className="field font-mono"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              maxLength={2000}
            />
          </div>
        ) : (
          <div>
            <label htmlFor="lc-text" className="label">
              Message text
            </label>
            <textarea
              id="lc-text"
              className="field min-h-[128px] resize-y leading-relaxed"
              placeholder="Paste the SMS, WhatsApp or email text you received…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={5000}
            />
          </div>
        )}

        <div>
          <p className="eyebrow mb-2">Try an example</p>
          <div className="flex flex-wrap gap-2">
            {samples.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  if (mode === "url") setUrl(s.value);
                  else setText(s.value);
                  run(mode, s.value);
                }}
                className={cn(
                  "rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-slate-300 transition hover:border-cyan-300/40 hover:bg-cyan-300/[0.06] hover:text-white",
                  compactSamples && "px-2.5",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" loading={busy}>
            <ScanSearch className="h-4 w-4" aria-hidden /> Check {mode === "url" ? "link" : "message"}
          </Button>
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <EyeOff className="h-3.5 w-3.5" aria-hidden /> The checker reads the text only — it never opens the link.
          </p>
        </div>
        <InlineError message={error} />
      </form>

      <div aria-live="polite" className="min-h-[240px]">
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div
              key={`${mode}-${runId}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {mode === "url" && urlResult ? <UrlVerdict result={urlResult} /> : msgResult ? <MessageVerdict result={msgResult} /> : null}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-6 text-center"
            >
              <ScanSearch className="h-7 w-7 text-slate-500" aria-hidden />
              <p className="mt-3 text-sm font-medium text-slate-300">Your verdict will appear here</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                Paste something you received, or tap an example to see how a look-alike link or a prize SMS is flagged.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
