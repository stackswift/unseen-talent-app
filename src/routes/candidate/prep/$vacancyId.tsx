import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { SafeMarkdown } from "@/components/app/SafeMarkdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { evaluatePrepLocally, synthesizePrepPackFromInvite } from "@/lib/prepFallback";
import { DIMENSION_LABELS, TRACK_LABELS, scoreLabel } from "@/lib/rubric";
import { isValidId } from "@/lib/vacancies";
import type { CandidateInviteItem, JdMockPrepPack, JdPrepAttemptFeedback } from "@/types/api";

export const Route = createFileRoute("/candidate/prep/$vacancyId")({
  head: () =>
    pageHead("JD Mock Prep", "Practice tailored engineering scenarios before your interview."),
  component: JdPrepPage,
});

function JdPrepPage() {
  const { vacancyId } = Route.useParams();
  const [pack, setPack] = useState<JdMockPrepPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, JdPrepAttemptFeedback>>({});
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setPack(null);
    setDrafts({});
    setFeedback({});

    if (!isValidId(vacancyId)) {
      setLoading(false);
      setError("Invalid vacancy link.");
      return;
    }

    api
      .get<JdMockPrepPack>(`/api/v1/prep/${encodeURIComponent(vacancyId)}`)
      .then((res) => {
        if (active) setPack(res);
      })
      .catch(async () => {
        // Fallback: synthesize tailored prep scenarios from the candidate's invite JD
        try {
          const res = await api.get<CandidateInviteItem[] | { invites?: CandidateInviteItem[] }>(
            "/api/v1/reveals/invites",
          );
          const list = Array.isArray(res) ? res : (res.invites ?? []);
          const invite = list.find((i) => i.vacancy_id === vacancyId);
          if (active && invite) {
            setPack(synthesizePrepPackFromInvite(invite));
          } else if (active) {
            setError("No invite found for this vacancy.");
          }
        } catch (err) {
          if (active) setError(errorMessage(err, "Could not load JD mock prep pack."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [vacancyId]);

  const handleCheck = async (promptId: string) => {
    const answer = (drafts[promptId] ?? "").trim();
    if (answer.length < 15) return;
    setEvaluatingId(promptId);
    try {
      const fb = await api.post<JdPrepAttemptFeedback>(
        `/api/v1/prep/${encodeURIComponent(vacancyId)}/attempt`,
        { prompt_id: promptId, answer_text: answer },
      );
      setFeedback((prev) => ({ ...prev, [promptId]: fb }));
    } catch {
      const fb = evaluatePrepLocally(promptId, answer);
      setFeedback((prev) => ({ ...prev, [promptId]: fb }));
    } finally {
      setEvaluatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Preparing tailored interview scenarios…
      </div>
    );
  }

  if (error || !pack) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold">Prep pack unavailable</h1>
        <p className="text-sm text-muted-foreground">{error ?? "Could not load prep pack."}</p>
        <Button asChild variant="outline">
          <Link to="/candidate/invites">Back to invites</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          to="/candidate/invites"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to invites
        </Link>
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-primary text-primary-foreground text-xs">
              {TRACK_LABELS[pack.role_track]}
            </Badge>
            <span className="text-xs font-medium text-muted-foreground">{pack.company_name}</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {pack.vacancy_title} — Mock Prep
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{pack.blind_jd_summary}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(pack.focus_skills ?? []).map((skill) => (
            <Badge key={skill} variant="secondary" className="text-xs">
              {skill}
            </Badge>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {(pack.prompts ?? []).map((prompt, idx) => {
          const fb = feedback[prompt.prompt_id];
          const text = drafts[prompt.prompt_id] ?? "";
          return (
            <article
              key={prompt.prompt_id}
              className="rounded-2xl border border-border bg-card p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
                  Scenario #{idx + 1} · {prompt.focus_skill}
                </span>
                <Badge variant="outline" className="text-xs">
                  {DIMENSION_LABELS[prompt.target_dimension]}
                </Badge>
              </div>

              <SafeMarkdown text={prompt.scenario_question} />

              <div className="space-y-2">
                <Textarea
                  rows={5}
                  value={text}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [prompt.prompt_id]: e.target.value }))
                  }
                  placeholder="Draft your answer here to check against strong rubric signals…"
                  className="font-mono text-sm"
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    disabled={evaluatingId === prompt.prompt_id || text.trim().length < 15}
                    onClick={() => void handleCheck(prompt.prompt_id)}
                  >
                    {evaluatingId === prompt.prompt_id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Evaluate practice answer
                  </Button>
                </div>
              </div>

              {fb && (
                <div className="rounded-xl border border-primary/25 bg-accent/35 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">Practice Rubric Feedback</span>
                    <Badge className="font-mono">
                      Band {fb.estimated_band}/3 · {scoreLabel(fb.estimated_band)}
                    </Badge>
                  </div>
                  {(fb.strengths_noted ?? []).length > 0 && (
                    <ul className="space-y-1 text-foreground/90">
                      {(fb.strengths_noted ?? []).map((s, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(fb.missing_mechanisms ?? []).length > 0 && (
                    <div className="space-y-1 text-muted-foreground">
                      <p className="font-semibold text-foreground">To strengthen:</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {(fb.missing_mechanisms ?? []).map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <details className="text-xs">
                <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                  What strong answers cover
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {(prompt.what_strong_answers_cover ?? []).map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </details>
            </article>
          );
        })}
      </div>
    </div>
  );
}
