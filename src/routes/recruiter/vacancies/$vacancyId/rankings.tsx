import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  LockKeyholeOpen,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { HighlightedAnswer, SafeMarkdown } from "@/components/app/SafeMarkdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import {
  DIMENSION_LABELS,
  DIMENSION_ORDER,
  DIMENSION_SHORT_LABELS,
  INTEGRITY_LABELS,
  SHORTLIST_LABELS,
  TRACK_LABELS,
  formatPercent,
  formatRelativeDate,
  scoreLabel,
} from "@/lib/rubric";
import { isValidId, normalizeVacancy, resolveEntityId } from "@/lib/vacancies";
import type {
  CandidateEvidenceBundle,
  RankedCandidateRow,
  RevealedContactInfo,
  ShortlistCandidateRequest,
  VacancyRecord,
} from "@/types/api";

export const Route = createFileRoute("/recruiter/vacancies/$vacancyId/rankings")({
  head: () => pageHead("Blind Rankings", "Evidence-first ranked shortlist for your vacancy."),
  component: RankingsPage,
});

function RankingsPage() {
  const { vacancyId } = Route.useParams();
  const queryClient = useQueryClient();
  const validVacancyId = isValidId(vacancyId);

  const rankingsQuery = useQuery({
    queryKey: ["rankings", vacancyId],
    queryFn: async () => {
      const res = await api.get<{
        vacancy?: unknown;
        rankings?: RankedCandidateRow[] | null;
        candidates?: RankedCandidateRow[] | null;
      }>(`/api/v1/vacancies/${encodeURIComponent(vacancyId)}/rankings`);
      const rawRows = Array.isArray(res) ? res : (res.rankings ?? res.candidates ?? []);
      const normalizedRows = rawRows.map((r) => {
        const rec = r as unknown as Record<string, unknown>;
        const cid = resolveEntityId(rec, "candidate_id") || r.candidate_id;
        return { ...r, candidate_id: cid };
      });
      return {
        vacancy: res && !Array.isArray(res) ? normalizeVacancy(res.vacancy) : null,
        rows: normalizedRows,
      };
    },
    enabled: Boolean(vacancyId) && validVacancyId,
  });

  const vacancy: VacancyRecord | null = rankingsQuery.data?.vacancy ?? null;
  const rows: RankedCandidateRow[] = rankingsQuery.data?.rows ?? [];
  const loading = validVacancyId && rankingsQuery.isLoading;
  const error = rankingsQuery.error
    ? errorMessage(rankingsQuery.error, "Could not load candidate rankings.")
    : null;

  // Evidence Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [evidence, setEvidence] = useState<CandidateEvidenceBundle | null>(null);
  const [drawerTab, setDrawerTab] = useState("rubric");
  const [highlightTurn, setHighlightTurn] = useState<number | null>(null);
  const [highlightQuote, setHighlightQuote] = useState<string | undefined>(undefined);
  const [shortlisting, setShortlisting] = useState(false);

  // Audited contact dialog state
  const [contactOpen, setContactOpen] = useState(false);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactHandle, setContactHandle] = useState("");
  const [contactInfo, setContactInfo] = useState<RevealedContactInfo | null>(null);

  const evidenceReqIdRef = useRef(0);
  const contactReqIdRef = useRef(0);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const openEvidence = async (row: RankedCandidateRow) => {
    if (!validVacancyId || !isValidId(row.candidate_id)) return;
    const reqId = ++evidenceReqIdRef.current;
    setDrawerOpen(true);
    setDrawerTab("rubric");
    setHighlightTurn(null);
    setHighlightQuote(undefined);
    setEvidenceLoading(true);
    setEvidence(null);
    try {
      const bundle = await api.get<CandidateEvidenceBundle>(
        `/api/v1/vacancies/${encodeURIComponent(vacancyId)}/candidates/${encodeURIComponent(row.candidate_id)}/evidence`,
      );
      if (evidenceReqIdRef.current !== reqId) return;
      setEvidence(bundle);
    } catch (err) {
      if (evidenceReqIdRef.current !== reqId) return;
      toast.error(errorMessage(err, "Could not load candidate evidence bundle."));
      setDrawerOpen(false);
    } finally {
      if (evidenceReqIdRef.current === reqId) setEvidenceLoading(false);
    }
  };

  const handleShortlist = async (candidateId: string) => {
    if (!validVacancyId || !isValidId(candidateId)) return;
    setShortlisting(true);
    try {
      const payload: ShortlistCandidateRequest = { unlock_jd_prep: true };
      await api.post(
        `/api/v1/vacancies/${encodeURIComponent(vacancyId)}/shortlist/${encodeURIComponent(candidateId)}`,
        payload,
      );
      queryClient.setQueryData<{ vacancy: VacancyRecord | null; rows: RankedCandidateRow[] }>(
        ["rankings", vacancyId],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            rows: prev.rows.map((r) =>
              r.candidate_id === candidateId
                ? {
                    ...r,
                    shortlist_status:
                      r.shortlist_status === "REVEALED" ? "REVEALED" : "SHORTLISTED",
                    jd_prep_unlocked: true,
                  }
                : r,
            ),
          };
        },
      );
      setEvidence((prev) =>
        prev && prev.candidate.candidate_id === candidateId
          ? {
              ...prev,
              candidate: {
                ...prev.candidate,
                shortlist_status:
                  prev.candidate.shortlist_status === "REVEALED" ? "REVEALED" : "SHORTLISTED",
                jd_prep_unlocked: true,
              },
            }
          : prev,
      );
      toast.success("Candidate shortlisted & JD mock prep unlocked.");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to shortlist candidate."));
    } finally {
      setShortlisting(false);
    }
  };

  const openContact = async (row: RankedCandidateRow) => {
    if (!validVacancyId || !isValidId(row.candidate_id)) return;
    const reqId = ++contactReqIdRef.current;
    setContactHandle(row.public_handle);
    setContactOpen(true);
    if (row.revealed_contact) {
      setContactInfo(row.revealed_contact);
      setContactLoading(false);
      return;
    }
    setContactInfo(null);
    setContactLoading(true);
    try {
      const res = await api.get<RevealedContactInfo>(
        `/api/v1/reveals/${encodeURIComponent(row.candidate_id)}/contact?vacancy_id=${encodeURIComponent(vacancyId)}`,
      );
      if (contactReqIdRef.current !== reqId) return;
      setContactInfo(res);
    } catch (err) {
      if (contactReqIdRef.current !== reqId) return;
      toast.error(errorMessage(err, "Could not fetch revealed contact details."));
      setContactOpen(false);
    } finally {
      if (contactReqIdRef.current === reqId) setContactLoading(false);
    }
  };

  const jumpToTranscriptTurn = (turnIndex: number, quote: string) => {
    setHighlightTurn(turnIndex);
    setHighlightQuote(quote);
    setDrawerTab("transcript");
    clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      document.getElementById(`drawer-turn-${turnIndex}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  if (!validVacancyId) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-border bg-card p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold">Invalid vacancy link</h1>
        <p className="text-sm text-muted-foreground">
          This rankings URL is missing a valid vacancy ID. Return to your open vacancies list to
          pick a vacancy.
        </p>
        <Button asChild variant="outline">
          <Link to="/recruiter">Back to Open Vacancies</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          to="/recruiter"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to vacancies
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {vacancy && (
                <Badge className="bg-primary text-primary-foreground text-xs">
                  {TRACK_LABELS[vacancy.role_track]}
                </Badge>
              )}
              <Badge variant="outline" className="gap-1.5 text-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Blind by default
              </Badge>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {vacancy?.title ?? "Candidate Rankings"}
            </h1>
            {vacancy && (
              <p className="max-w-2xl text-sm text-muted-foreground">{vacancy.blind_jd_summary}</p>
            )}
          </div>
        </div>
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
        <div className="flex min-h-[35vh] items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading ranked blind pool…
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-3">
          <ShieldCheck className="mx-auto h-8 w-8 text-primary" />
          <h2 className="text-base font-semibold">No matching verified candidates yet</h2>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Candidates who complete the adaptive assessment and meet your minimum rubric threshold
            will appear here automatically under anonymous handles.
          </p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="rankings-caption"
          className="table-wrapper"
        >
          <table className="shortlist-table text-sm">
            <caption id="rankings-caption" className="sr-only">
              Blind ranked candidate shortlist
            </caption>
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="px-4 py-3">
                  Handle
                </th>
                <th scope="col" className="px-4 py-3">
                  Rank
                </th>
                <th scope="col" className="px-4 py-3">
                  Match
                </th>
                <th scope="col" className="px-4 py-3">
                  Rubric
                </th>
                <th scope="col" className="px-4 py-3">
                  Verified Skills
                </th>
                <th scope="col" className="px-4 py-3">
                  Integrity
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row, idx) => {
                const isRevealed = row.shortlist_status === "REVEALED";
                return (
                  <tr key={row.candidate_id} className="hover:bg-secondary/35 transition-colors">
                    <th
                      scope="row"
                      className="px-4 py-3.5 text-left font-mono text-sm font-semibold"
                    >
                      {row.public_handle}
                    </th>
                    <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-primary tabular-nums">
                      {formatPercent(row.final_match_score)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        <span className="font-mono text-xs font-semibold tabular-nums">
                          {row.canonical_total} / 12
                        </span>
                        <div className="flex flex-wrap gap-1 text-[10px] font-mono text-muted-foreground">
                          {DIMENSION_ORDER.map((d) => (
                            <span
                              key={d}
                              className="rounded bg-secondary px-1.5 py-0.5"
                              title={DIMENSION_LABELS[d]}
                            >
                              {DIMENSION_SHORT_LABELS[d]}:{row.dimension_scores?.[d] ?? 0}
                            </span>
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {(row.verified_must_haves ?? []).length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          (row.verified_must_haves ?? []).map((skill) => (
                            <Badge key={skill} variant="secondary" className="text-[11px]">
                              {skill}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={row.integrity_tier === "CLEAN" ? "secondary" : "outline"}
                        className={`text-[11px] ${
                          row.integrity_tier === "FLAGGED_HIGH"
                            ? "border-destructive/40 text-destructive"
                            : ""
                        }`}
                      >
                        {INTEGRITY_LABELS[row.integrity_tier]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Badge variant="outline" className="text-[11px]">
                          {SHORTLIST_LABELS[row.shortlist_status]}
                        </Badge>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void openEvidence(row)}
                          className="h-8 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                        {isRevealed && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void openContact(row)}
                            className="h-8 text-xs"
                          >
                            <LockKeyholeOpen className="h-3.5 w-3.5" />
                            View Contact
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Candidate Evidence Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-6">
          {evidenceLoading || !evidence ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading evidence bundle…
            </div>
          ) : (
            <div className="space-y-6">
              <SheetHeader className="space-y-2 border-b border-border pb-4 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {evidence.candidate.public_handle}
                  </Badge>
                  <Badge className="bg-primary text-primary-foreground text-xs font-mono">
                    {formatPercent(evidence.candidate.final_match_score)} match ·{" "}
                    {evidence.candidate.canonical_total}/12
                  </Badge>
                </div>
                <SheetTitle className="text-xl">Candidate Evidence Dossier</SheetTitle>
                <SheetDescription>
                  Blind review only — contact details remain hidden until the candidate consents.
                </SheetDescription>
              </SheetHeader>

              <Tabs value={drawerTab} onValueChange={setDrawerTab} className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="rubric">Rubric</TabsTrigger>
                  <TabsTrigger value="transcript">Transcript</TabsTrigger>
                  <TabsTrigger value="resume">Blind Resume</TabsTrigger>
                </TabsList>

                <TabsContent value="rubric" className="space-y-3">
                  {(evidence.scorecard?.evaluations ?? []).map((ev) => (
                    <article
                      key={ev.dimension}
                      className="rounded-xl border border-border bg-secondary/25 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{DIMENSION_LABELS[ev.dimension]}</h3>
                        <Badge
                          variant={ev.score >= 2 ? "default" : "outline"}
                          className="font-mono text-xs"
                        >
                          {ev.score}/3 · {scoreLabel(ev.score)}
                        </Badge>
                      </div>
                      <blockquote className="rounded-md border-l-2 border-primary/60 bg-card px-3 py-2 text-xs leading-relaxed">
                        &ldquo;{ev.cited_evidence_quote}&rdquo;
                      </blockquote>
                      <p className="text-xs text-muted-foreground">{ev.technical_justification}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() =>
                          jumpToTranscriptTurn(ev.cited_turn_index, ev.cited_evidence_quote)
                        }
                      >
                        <ArrowDownRight className="h-3.5 w-3.5" />
                        Jump to Turn #{ev.cited_turn_index}
                      </Button>
                    </article>
                  ))}
                </TabsContent>

                <TabsContent value="transcript" className="space-y-3">
                  {(evidence.transcript ?? []).map((turn) => {
                    const isActive = highlightTurn === turn.turn_index;
                    return (
                      <article
                        key={turn.turn_index}
                        id={`drawer-turn-${turn.turn_index}`}
                        className={`rounded-xl border p-4 space-y-2.5 ${
                          isActive ? "border-primary bg-accent/25" : "border-border bg-card"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-primary">
                            Turn #{turn.turn_index} · {DIMENSION_LABELS[turn.target_dimension]}
                          </span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            L{turn.difficulty_level}
                          </Badge>
                        </div>
                        <SafeMarkdown text={turn.question_text} />
                        {turn.answer_text && (
                          <div className="rounded-lg border border-border bg-secondary/40 p-3">
                            <HighlightedAnswer
                              answer={turn.answer_text}
                              highlightQuote={isActive ? highlightQuote : undefined}
                            />
                          </div>
                        )}
                      </article>
                    );
                  })}
                </TabsContent>

                <TabsContent value="resume" className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="gap-1">
                      <CheckCircle2 className="h-3 w-3 text-primary" />
                      {evidence.blind_profile?.blinded_claims_json?.redacted_entity_count ?? 0}{" "}
                      identifiers redacted
                    </Badge>
                    <span>
                      Experience:{" "}
                      {(
                        evidence.blind_profile?.blinded_claims_json?.experience_band ?? ""
                      ).replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(evidence.blind_profile?.extracted_skills ?? []).map((skill) => (
                      <Badge key={skill} variant="outline" className="text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                  {(evidence.blind_profile?.blinded_claims_json?.projects ?? []).map((p, idx) => (
                    <div
                      key={`${p.project_label}-${idx}`}
                      className="rounded-xl border border-border bg-secondary/30 p-4 space-y-1.5"
                    >
                      <h4 className="text-sm font-semibold">{p.project_label}</h4>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {p.architecture_summary}
                      </p>
                    </div>
                  ))}
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                {evidence.candidate.shortlist_status === "RANKED" ? (
                  <Button
                    type="button"
                    disabled={shortlisting}
                    onClick={() => void handleShortlist(evidence.candidate.candidate_id)}
                  >
                    {shortlisting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserCheck className="h-4 w-4" />
                    )}
                    Shortlist &amp; Unlock JD Prep
                  </Button>
                ) : (
                  <Badge variant="secondary" className="gap-1.5 py-1.5 px-3 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                    {SHORTLIST_LABELS[evidence.candidate.shortlist_status]}
                  </Badge>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Audited Contact Reveal Dialog */}
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-mono">{contactHandle} — Contact Revealed</DialogTitle>
            <DialogDescription>
              Unlocked by mutual candidate consent exclusively for this vacancy.
            </DialogDescription>
          </DialogHeader>
          {contactLoading || !contactInfo ? (
            <div className="flex h-24 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching audited contact…
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-secondary/40 p-4 text-sm">
              <p className="text-base font-semibold text-foreground">{contactInfo.full_name}</p>
              <p className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-4 w-4 text-primary" />
                <a href={`mailto:${contactInfo.email}`} className="text-foreground hover:underline">
                  {contactInfo.email}
                </a>
              </p>
              {contactInfo.phone && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-4 w-4 text-primary" />
                  <span>{contactInfo.phone}</span>
                </p>
              )}
              {contactInfo.revealed_at && (
                <p className="pt-2 border-t border-border font-mono text-[11px] text-muted-foreground">
                  Revealed {formatRelativeDate(contactInfo.revealed_at)}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
