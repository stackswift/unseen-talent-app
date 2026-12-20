import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  LockKeyholeOpen,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { SHORTLIST_LABELS, TRACK_LABELS, formatPercent, formatRelativeDate } from "@/lib/rubric";
import { isValidId, resolveEntityId } from "@/lib/vacancies";
import type { CandidateInviteItem, ConsentRevealRequest, ConsentRevealResponse } from "@/types/api";

export const Route = createFileRoute("/candidate/invites")({
  head: () =>
    pageHead("Invites & Reveal", "Manage recruiter shortlist invites and identity reveal consent."),
  component: InvitesPage,
});

function InvitesPage() {
  const [invites, setInvites] = useState<CandidateInviteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CandidateInviteItem | null>(null);
  const [consenting, setConsenting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<CandidateInviteItem[] | { invites?: CandidateInviteItem[] }>("/api/v1/reveals/invites")
      .then((res) => {
        if (!active) return;
        const rawList = Array.isArray(res) ? res : (res.invites ?? []);
        const list = rawList.map((item) => {
          const rec = item as unknown as Record<string, unknown>;
          const inviteId = resolveEntityId(rec, "invite_id") || item.invite_id;
          return { ...item, invite_id: inviteId };
        });
        setInvites(list);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, "Could not load shortlist invites."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConsentReveal = async () => {
    if (!selected || !isValidId(selected.invite_id)) return;
    setConsenting(true);
    try {
      const payload: ConsentRevealRequest = {
        invite_id: selected.invite_id,
        vacancy_id: selected.vacancy_id,
        consent_confirmed: true,
        disclosed_fields: ["full_name", "email", "phone"],
      };
      const res = await api.post<ConsentRevealResponse>(
        `/api/v1/reveals/${encodeURIComponent(selected.invite_id)}/consent`,
        payload,
      );
      setInvites((prev) =>
        prev.map((inv) =>
          inv.invite_id === selected.invite_id
            ? {
                ...inv,
                shortlist_status: "REVEALED",
                audit_log_id: res.audit_log_id,
                revealed_at: res.revealed_at,
                revealed_fields: ["Full Name", "Email", "Phone"],
              }
            : inv,
        ),
      );
      toast.success("Identity revealed exclusively for this vacancy.");
      setSelected(null);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to record reveal consent."));
    } finally {
      setConsenting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
          Mutual Consent
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Shortlist Invites &amp; PII Reveal
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Recruiters only see your anonymous handle until you explicitly accept an invite here.
          Every reveal is logged with an immutable audit ID and scoped to one vacancy.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[30vh] items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading shortlist invites…
        </div>
      ) : invites.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-3">
          <ShieldCheck className="mx-auto h-8 w-8 text-primary" />
          <h2 className="text-base font-semibold">No shortlist invites yet</h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Once a recruiter shortlists your blind dossier based on your verified scorecard, their
            invite and JD-specific prep pack will appear here.
          </p>
          <div className="pt-2">
            <Button asChild variant="outline">
              <Link to="/candidate/onboarding">View blind profile</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {invites.map((inv) => {
            const isRevealed = inv.shortlist_status === "REVEALED";
            return (
              <article
                key={inv.invite_id}
                className="rounded-2xl border border-border bg-card p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold tracking-tight">{inv.vacancy_title}</h2>
                      <Badge variant={isRevealed ? "default" : "secondary"} className="text-xs">
                        {SHORTLIST_LABELS[inv.shortlist_status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {inv.company_name} · {TRACK_LABELS[inv.role_track]} · Invited{" "}
                      {formatRelativeDate(inv.invited_at)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-primary/25 bg-accent/50 px-3.5 py-2 text-center">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Match
                    </p>
                    <p className="font-mono text-lg font-bold text-primary tabular-nums">
                      {formatPercent(inv.final_match_score)}
                    </p>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-muted-foreground">
                  {inv.blind_jd_summary}
                </p>

                {isRevealed && inv.audit_log_id && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/25 bg-accent/35 px-3.5 py-2.5 text-xs text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      Contact revealed (
                      {inv.revealed_fields?.join(", ") ?? "Full Name, Email, Phone"}) · Audit ID{" "}
                      <code className="font-mono font-semibold">{inv.audit_log_id}</code>
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                  {inv.jd_prep_unlocked && isValidId(inv.vacancy_id) && (
                    <Button asChild variant="outline">
                      <Link to="/candidate/prep/$vacancyId" params={{ vacancyId: inv.vacancy_id }}>
                        <BookOpenCheck className="h-4 w-4" />
                        Open JD Mock Prep
                      </Link>
                    </Button>
                  )}

                  {!isRevealed && (
                    <Button type="button" onClick={() => setSelected(inv)}>
                      <LockKeyholeOpen className="h-4 w-4" />
                      Accept Invite &amp; Reveal Identity
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reveal contact details?</DialogTitle>
            <DialogDescription>
              You are consenting to disclose your <strong>full name, email, and phone</strong>{" "}
              exclusively to <strong>{selected?.company_name}</strong> for{" "}
              <strong>{selected?.vacancy_title}</strong>. This action is recorded in the audit log
              and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={consenting} onClick={() => void handleConsentReveal()}>
              {consenting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm &amp; reveal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
