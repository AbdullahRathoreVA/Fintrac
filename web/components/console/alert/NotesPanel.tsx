"use client";

import { useState, type FormEvent } from "react";
import { MessageSquare, Send } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import type { AlertDetail } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { InlineError } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";

export function NotesPanel({ detail, onChange }: { detail: AlertDetail; onChange: (d: AlertDetail) => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const d = await api<AlertDetail>(`/alerts/${detail.alert.id}/notes`, { method: "POST", body: { body: body.trim() } });
      onChange(d);
      setBody("");
      toast("Note added.", "success");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Case notes" subtitle={`${detail.notes.length} ${detail.notes.length === 1 ? "note" : "notes"}`} icon={<MessageSquare className="h-4 w-4" />} />
      <div className="space-y-4 p-5">
        {detail.notes.length > 0 ? (
          <ul className="space-y-3">
            {detail.notes.map((n) => (
              <li key={n.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-200">{n.author}</span>
                  <time className="text-slate-500" dateTime={n.created_at}>
                    {formatDateTime(n.created_at)}
                  </time>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{n.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No notes yet. Record what you checked and what you found.</p>
        )}
        <form onSubmit={submit} className="space-y-2">
          <label htmlFor="new-note" className="sr-only">
            Add a note
          </label>
          <textarea
            id="new-note"
            className="field min-h-[84px] resize-y"
            placeholder="Add a note for the case record…"
            value={body}
            maxLength={4000}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary" loading={busy} disabled={!body.trim()}>
              <Send className="h-3.5 w-3.5" aria-hidden /> Add note
            </Button>
          </div>
          <InlineError message={error} />
        </form>
      </div>
    </Card>
  );
}
