import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertCircle, ArrowDownRight, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { HighlightedAnswer, SafeMarkdown } from "@/components/app/SafeMarkdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { DIMENSION_LABELS, TRACK_LABELS, scoreLabel } from "@/lib/rubric";
import { isValidId } from "@/lib/vacancies";
import { EMPTY_TASKS, useCoachChecklistStore } from "@/stores/coachChecklistStore";
import type { ScorecardReportResponse } from "@/types/api";

export const Route = createFileRoute("/candidate/report/$sessionId")({
  head: () =>
    pageHead("Verified Scorecard", "Evidence-backed 4D technical rubric and coaching plan."),
  component: ScorecardPage,
});

function ScorecardPage() {
  const { sessionId } = Route.useParams();
  const [report, setReport] = useState<ScorecardReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTurn, setActiveTurn] = useState<number | null>(null);
  const [activeQuote, setActiveQuote] = useState<string | undefined>(undefined);

  const doneIds = useCoachChecklistStore((s) => s.done[sessionId] ?? EMPTY_TASKS);
  const toggleTask = useCoachChecklistStore((s) => s.toggle);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setReport(null);
    setActiveTurn(null);
    setActiveQuote(undefined);
    if (!isValidId(sessionId)) {
      setLoading(false);
      setError("Invalid assessment session link.");
      return;
    }
    api
      .get<ScorecardReportResponse>(`/api/v1/assessments/${encodeURIComponent(sessionId)}/report`)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, "Scorecard is not ready yet."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const jumpToEvidence = (turnIndex: number, quote: string) => {
    setActiveTurn(turnIndex);
    setActiveQuote(quote);
    requestAnimationFrame(() => {
      document.getElementById(`transcript-turn-${turnIndex}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading verified scorecard…
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold">Scorecard unavailable</h1>
        <p className="text-sm text-muted-foreground">{error ?? "Could not locate report."}</p>
        <div className="flex justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/candidate/assessment/$sessionId/grading" params={{ sessionId }}>
              Check grading status
            </Link>
          </Button>
          <Button asChild>
            <Link to="/candidate/onboarding">Blind profile</Link>
          </Button>
        </div>
      </div>
    );
  }

  const turns = report.turns ?? [];
  const verifiedSkills = report.verified_skills ?? [];
  const evaluations = report.evaluations ?? [];
  const priorityGaps = report.coaching_plan?.priority_gaps ?? [];
  const mockDrills = report.coaching_plan?.mock_drill_questions ?? [];

  return (
    <div className="space-y-8">
      {/* Scorecard Hero */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                {report.public_handle}
              </Badge>
              <Badge className="bg-primary text-primary-foreground text-xs">
                {TRACK_LABELS[report.role_track] ?? report.role_track}
              </Badge>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">Verified Technical Scorecard</h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Every score below is backed by a verbatim quote from your own interview transcript.
              Click any dimension&apos;s jump button to inspect the cited answer in context.
            </p>
          </div>

          <div className="rounded-xl border border-primary/25 bg-accent/50 px-6 py-4 text-center min-w-[140px]">
            <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
              Canonical Total
            </p>
            <p className="mt-1 font-mono text-3xl font-bold text-primary tabular-nums">
              {report.canonical_total}
              <span className="text-base font-normal text-muted-foreground"> / 12</span>
            </p>
          </div>
        </div>

        {verifiedSkills.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
            {verifiedSkills.map((s) => (
              <Badge key={s.skill_tag} variant="secondary" className="gap-1.5 text-xs py-1 px-2.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                {s.skill_tag} · {s.verified_level}/3
              </Badge>
            ))}
          </div>
        )}
      </section>

      {/* 4D Rubric Evaluations */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Four-Dimension Rubric Evidence</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {evaluations.map((ev) => (
            <article
              key={ev.dimension}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">
                    {DIMENSION_LABELS[ev.dimension] ?? ev.dimension}
                  </h3>
                  <Badge
                    variant={ev.score >= 2 ? "default" : "outline"}
                    className="font-mono text-xs"
                  >
                    {ev.score}/3 · {scoreLabel(ev.score)}
                  </Badge>
                </div>

                {/* Score bar */}
                <div className="flex gap-1.5" aria-hidden="true">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-2 flex-1 rounded-full ${
                        ev.score >= step ? "bg-primary" : "bg-secondary"
                      }`}
                    />
                  ))}
                </div>

                <blockquote className="rounded-lg border-l-2 border-primary/60 bg-secondary/45 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
                  &ldquo;{ev.cited_evidence_quote}&rdquo;
                </blockquote>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {ev.technical_justification}
                </p>
              </div>

              {turns.length > 0 && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => jumpToEvidence(ev.cited_turn_index, ev.cited_evidence_quote)}
                    className="h-8 text-xs"
                  >
                    <ArrowDownRight className="h-3.5 w-3.5" />
                    Jump to Turn #{ev.cited_turn_index}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Coaching Roadmap */}
      <section className="rounded-2xl border border-border bg-card p-6 space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold tracking-tight">Personalized Coaching Roadmap</h2>
          {report.coaching_plan?.summary_encouragement && (
            <p className="text-sm text-muted-foreground">
              {report.coaching_plan.summary_encouragement}
            </p>
          )}
        </div>

        {priorityGaps.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Priority Practice Tasks
            </h3>
            <div className="space-y-3">
              {priorityGaps.map((gap, idx) => {
                const taskId = `${gap.target_dimension}-${idx}`;
                const checked = doneIds.includes(taskId);
                return (
                  <label
                    key={taskId}
                    className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-colors ${
                      checked
                        ? "border-primary/40 bg-accent/35"
                        : "border-border bg-secondary/25 hover:bg-secondary/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTask(sessionId, taskId)}
                      className="mt-1 h-4 w-4 shrink-0 accent-primary"
                    />
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            checked ? "line-through text-muted-foreground" : "text-foreground"
                          }`}
                        >
                          {gap.concrete_practice_task}
                        </span>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          ~{gap.estimated_hours}h ·{" "}
                          {DIMENSION_LABELS[gap.target_dimension] ?? gap.target_dimension}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <strong>Observed gap:</strong> {gap.observed_gap}
                      </p>
                      <p className="text-xs text-destructive/90">
                        <strong>Rejection risk if unfixed:</strong> {gap.rejection_risk_if_unfixed}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {mockDrills.length > 0 && (
          <div className="space-y-2.5 border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Follow-Up Mock Drills
            </h3>
            <ul className="space-y-2 text-sm">
              {mockDrills.map((q, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-border bg-secondary/35 px-4 py-3 text-foreground/90"
                >
                  {q}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Full Transcript with Verbatim Highlighting */}
      {turns.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">Verified Transcript</h2>
          <div className="space-y-4">
            {turns.map((turn) => {
              const highlighted = activeTurn === turn.turn_index;
              return (
                <article
                  key={turn.turn_index}
                  id={`transcript-turn-${turn.turn_index}`}
                  className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                    highlighted
                      ? "border-primary bg-accent/25 ring-2 ring-primary/20"
                      : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
                      Turn #{turn.turn_index} ·{" "}
                      {DIMENSION_LABELS[turn.target_dimension] ?? turn.target_dimension}
                    </span>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      L{turn.difficulty_level}
                    </Badge>
                  </div>
                  <SafeMarkdown text={turn.question_text} />
                  {turn.answer_text && (
                    <div className="rounded-xl border border-border bg-secondary/40 p-4">
                      <HighlightedAnswer
                        answer={turn.answer_text}
                        highlightQuote={highlighted ? activeQuote : undefined}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
