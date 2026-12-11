"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Flag,
  RotateCcw,
  Send,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { AlertDetail, AlertStatus, UserSummary } from "@/lib/types";
import { useAuth } from "@/components/console/AuthContext";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { InlineError } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";

const CLOSED: AlertStatus[] = ["cleared", "referred"];

function actionFor(target: AlertStatus, from: AlertStatus) {
  if (CLOSED.includes(from) && target === "in_review")
    return { label: "Reopen case", icon: RotateCcw, variant: "secondary" as const, hint: "Supervisors only" };
  switch (target) {
    case "in_review":
      return { label: "Start review", icon: ClipboardList, variant: "secondary" as const };
    case "escalated":
      return { label: "Escalate", icon: TrendingUp, variant: "secondary" as const };
    case "cleared":
      return { label: "Clear — no issue found", icon: CheckCircle2, variant: "success" as const };
    case "referred":
      return { label: "Refer for action", icon: Flag, variant: "danger" as const };
    case "new":
      return { label: "Return to new", icon: RotateCcw, variant: "ghost" as const };
  }
}

export function WorkflowPanel({ detail, onChange }: { detail: AlertDetail; onChange: (d: AlertDetail) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const a = detail.alert;
  const isSupervisor = user?.role === "supervisor";
  const users = useApi<UserSummary[]>(isSupervisor ? "/users" : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<AlertStatus | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const patch = async (body: { status?: AlertStatus; assignee_id?: number; note?: string }, key: string, success: string) => {
    setBusy(key);
    setError(null);
    try {
      const d = await api<AlertDetail>(`/alerts/${a.id}`, { method: "PATCH", body });
      onChange(d);
      toast(success, "success");
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const move = (target: AlertStatus) => {
    if (CLOSED.includes(target)) {
      setClosing(target);
      setNote("");
      setNoteError(null);
      return;
    }
    patch({ status: target }, target, `Status changed to ${detail.statuses[target]}.`);
  };

  const confirmClose = async () => {
    if (!closing) return;
    if (note.trim().length < 3) {
      setNoteError("Write a short note explaining the decision. It is saved to the case record.");
      return;
    }
    const ok = await patch({ status: closing, note: note.trim() }, closing, `Case ${closing === "cleared" ? "cleared" : "referred"} and note saved.`);
    if (ok) setClosing(null);
  };

  return (
    <Card>
      <CardHeader title="Investigation" subtitle="Your decision is recorded; FinTrac takes no action on the account." icon={<ShieldCheck className="h-4 w-4" />} />
      <div className="space-y-4 p-5">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Status</dt>
            <dd className="mt-1">
              <StatusBadge status={a.status} label={a.status_label} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Assignee</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-slate-200">
              <UserRound className="h-3.5 w-3.5 text-slate-400" aria-hidden />
              {a.assignee?.name ?? <span className="text-slate-500">Unassigned</span>}
            </dd>
          </div>
        </dl>

        <div className="space-y-2">
          <p className="eyebrow">Next step</p>
          <div className="flex flex-col gap-2">
            {detail.allowed_transitions.map((t) => {
              const act = actionFor(t, a.status);
              if (!act) return null;
              return (
                <Button
                  key={t}
                  variant={act.variant}
                  className="w-full justify-start"
                  loading={busy === t}
                  disabled={!!busy}
                  onClick={() => move(t)}
                >
                  <act.icon className="h-4 w-4" aria-hidden />
                  {act.label}
                  {"hint" in act && act.hint && <span className="ml-auto text-[0.7rem] font-normal text-slate-500">{act.hint}</span>}
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-white/[0.06] pt-4">
          <p className="eyebrow">Assignment</p>
          {user && a.assignee?.id !== user.id && (
            <Button
              className="w-full justify-start"
              loading={busy === "assign-me"}
              disabled={!!busy}
              onClick={() => patch({ assignee_id: user.id }, "assign-me", "Assigned to you.")}
            >
              <UserPlus className="h-4 w-4" aria-hidden /> Assign to me
            </Button>
          )}
          {isSupervisor && (
            <div>
              <label htmlFor="assignee" className="label flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" aria-hidden /> Assign to a team member
              </label>
              <select
                id="assignee"
                className="field"
                disabled={!!busy || !users.data}
                value={a.assignee?.id ?? ""}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const who = users.data?.find((u) => u.id === id);
                  if (id) patch({ assignee_id: id }, "assign", `Assigned to ${who?.name ?? "team member"}.`);
                }}
              >
                <option value="" disabled>
                  {users.loading ? "Loading team…" : "Choose a person"}
                </option>
                {users.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
          {!isSupervisor && a.assignee && user && a.assignee.id === user.id && (
            <p className="text-xs text-slate-500">This case is assigned to you. Only a supervisor can reassign it to someone else.</p>
          )}
        </div>

        <InlineError message={error} />
      </div>

      <Modal
        open={!!closing}
        onClose={() => setClosing(null)}
        title={closing === "cleared" ? "Clear this case" : "Refer this case for action"}
        description={
          closing === "cleared"
            ? "Record why no issue was found. The note is added to the case history."
            : "Record why the case needs follow-up by the responsible team. FinTrac does not block or change the account."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setClosing(null)}>
              Cancel
            </Button>
            <Button variant={closing === "cleared" ? "success" : "danger"} onClick={confirmClose} loading={!!busy}>
              <Send className="h-4 w-4" aria-hidden /> {closing === "cleared" ? "Clear case" : "Refer case"}
            </Button>
          </>
        }
      >
        <label htmlFor="decision-note" className="label">
          Decision note <span className="text-rose-300">*</span>
        </label>
        <textarea
          id="decision-note"
          className="field min-h-[120px] resize-y"
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteError(null);
          }}
          maxLength={4000}
          placeholder={
            closing === "cleared"
              ? "e.g. Customer confirmed the new phone through the registered number; spending matches a known trip."
              : "e.g. Device shared with several unrelated customers and rapid transfers to new payees; needs follow-up."
          }
          aria-invalid={!!noteError}
          aria-describedby={noteError ? "decision-note-error" : undefined}
          required
        />
        {noteError && (
          <p id="decision-note-error" className="mt-2 text-xs text-rose-300">
            {noteError}
          </p>
        )}
        {error && <InlineError message={error} className="mt-3" />}
      </Modal>
    </Card>
  );
}
