import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RubricWeightSliders } from "@/components/app/RubricWeightSliders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { DEFAULT_RUBRIC_WEIGHTS, TRACK_LABELS, TRACK_ORDER } from "@/lib/rubric";
import { isValidId, unwrapCreatedVacancy } from "@/lib/vacancies";
import type { CreateVacancyRequest, RoleTrack, RubricWeightsMap, VacancyRecord } from "@/types/api";

export const Route = createFileRoute("/recruiter/vacancies/new")({
  head: () =>
    pageHead("New Vacancy", "Configure blind hiring rubric weights and publish a vacancy."),
  component: NewVacancyPage,
});

function parseCommaList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function NewVacancyPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState("");
  const [roleTrack, setRoleTrack] = useState<RoleTrack>("BACKEND");
  const [summary, setSummary] = useState("");
  const [mustHaves, setMustHaves] = useState("");
  const [niceToHaves, setNiceToHaves] = useState("");
  const [minTotal, setMinTotal] = useState(6);
  const [alpha, setAlpha] = useState(0.65);
  const [weights, setWeights] = useState<RubricWeightsMap>({ ...DEFAULT_RUBRIC_WEIGHTS });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Enter a vacancy title.");
      return;
    }
    if (summary.trim().length < 10) {
      setError("Blind job summary must be at least 10 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: CreateVacancyRequest = {
        title: title.trim(),
        role_track: roleTrack,
        blind_jd_summary: summary.trim(),
        must_have_skills: parseCommaList(mustHaves),
        nice_to_have_skills: parseCommaList(niceToHaves),
        min_verified_total: minTotal,
        rubric_weights_json: weights,
        alpha_rubric_weight: alpha,
      };
      const res = await api.post<VacancyRecord | { vacancy?: VacancyRecord }>(
        "/api/v1/vacancies",
        payload,
      );
      const created = unwrapCreatedVacancy(res);
      void queryClient.invalidateQueries({ queryKey: ["vacancies"] });
      toast.success("Vacancy published and rankings initialized.");
      if (created && isValidId(created.id)) {
        void navigate({
          to: "/recruiter/vacancies/$vacancyId/rankings",
          params: { vacancyId: created.id },
        });
      } else {
        void navigate({ to: "/recruiter" });
      }
    } catch (err) {
      setError(errorMessage(err, "Failed to publish vacancy."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Link
          to="/recruiter"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to vacancies
        </Link>
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Publish New Vacancy</h1>
          <p className="text-sm text-muted-foreground">
            Define skill expectations and tune how verified rubric scores blend with semantic resume
            matching.
          </p>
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

      <form
        method="post"
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6"
        noValidate
      >
        <div className="space-y-1.5">
          <Label htmlFor="vac-title">
            Role title <span className="text-destructive">*</span>
          </Label>
          <Input
            id="vac-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Backend Engineer — Payments Platform"
            className="h-11"
          />
        </div>

        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium">Primary role track</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {TRACK_ORDER.map((t) => (
              <label
                key={t}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                  roleTrack === t
                    ? "border-primary bg-accent/60 text-accent-foreground"
                    : "border-border bg-card hover:bg-secondary/60"
                }`}
              >
                <input
                  type="radio"
                  name="role_track"
                  value={t}
                  checked={roleTrack === t}
                  onChange={() => setRoleTrack(t)}
                  className="accent-primary"
                />
                {TRACK_LABELS[t]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="vac-summary">
            Blind job summary <span className="text-destructive">*</span>
          </Label>
          <Textarea
            id="vac-summary"
            rows={4}
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Describe core engineering problems, reliability invariants, and on-call scope (minimum 10 characters)…"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="vac-must">Must-have skills (comma-separated)</Label>
            <Input
              id="vac-must"
              value={mustHaves}
              onChange={(e) => setMustHaves(e.target.value)}
              placeholder="PostgreSQL, Connection Pooling, Go"
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vac-nice">Nice-to-have skills (comma-separated)</Label>
            <Input
              id="vac-nice"
              value={niceToHaves}
              onChange={(e) => setNiceToHaves(e.target.value)}
              placeholder="Kubernetes, Redis, Kafka"
              className="h-11"
            />
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <Label htmlFor="vac-min">Minimum verified rubric score</Label>
              <span className="font-mono font-semibold text-primary tabular-nums">
                {minTotal} / 12
              </span>
            </div>
            <input
              id="vac-min"
              type="range"
              min={0}
              max={12}
              step={1}
              value={minTotal}
              onChange={(e) => setMinTotal(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-border accent-primary"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <Label htmlFor="vac-alpha">Rubric vs. Resume blend (α)</Label>
              <span className="font-mono font-semibold text-primary tabular-nums">
                {Math.round(alpha * 100)}% rubric
              </span>
            </div>
            <input
              id="vac-alpha"
              type="range"
              min={0.4}
              max={0.9}
              step={0.05}
              value={alpha}
              onChange={(e) => setAlpha(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-border accent-primary"
            />
          </div>
        </div>

        <RubricWeightSliders value={weights} onChange={setWeights} />

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button asChild variant="outline">
            <Link to="/recruiter">Cancel</Link>
          </Button>
          <Button type="submit" disabled={submitting} className="h-11 px-6">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Publishing…" : "Publish vacancy & rank candidates"}
          </Button>
        </div>
      </form>
    </div>
  );
}
