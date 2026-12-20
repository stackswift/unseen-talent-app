import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, FilePlus2, Loader2, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { TRACK_LABELS, formatRelativeDate } from "@/lib/rubric";
import type { VacancyRecord } from "@/types/api";

export const Route = createFileRoute("/recruiter/")({
  head: () =>
    pageHead("Recruiter Dashboard", "Manage vacancies and inspect blind candidate rankings."),
  component: RecruiterHomePage,
});

function RecruiterHomePage() {
  const [vacancies, setVacancies] = useState<VacancyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .get<VacancyRecord[] | { vacancies?: VacancyRecord[] }>("/api/v1/vacancies")
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : (res.vacancies ?? []);
        setVacancies(list);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, "Could not load vacancies."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
            Recruiter Workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Open Vacancies</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Create role-specific rubric weights to rank verified engineers anonymously before
            requesting mutual contact reveals.
          </p>
        </div>

        <Button asChild size="lg">
          <Link to="/recruiter/vacancies/new">
            <FilePlus2 className="h-4 w-4" />
            New vacancy
          </Link>
        </Button>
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
          Loading vacancies…
        </div>
      ) : vacancies.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-4">
          <Users className="mx-auto h-8 w-8 text-primary" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold">No vacancies published yet</h2>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Publish your first vacancy with custom rubric weights to see blind, evidence-backed
              rankings.
            </p>
          </div>
          <Button asChild>
            <Link to="/recruiter/vacancies/new">Create first vacancy</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {vacancies.map((vac) => (
            <article
              key={vac.vacancy_id}
              className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6 hover:border-primary/40 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge className="bg-primary text-primary-foreground text-xs">
                    {TRACK_LABELS[vac.role_track]}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    Min {vac.min_verified_total}/12 · {formatRelativeDate(vac.created_at)}
                  </span>
                </div>

                <h2 className="text-lg font-semibold tracking-tight">{vac.title}</h2>
                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {vac.blind_jd_summary}
                </p>

                {(vac.must_have_skills ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(vac.must_have_skills ?? []).map((skill) => (
                      <Badge key={skill} variant="secondary" className="text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  {vac.eligible_pool_count ?? 0} eligible · {vac.shortlisted_count ?? 0} shortlisted
                </span>
                <Button asChild size="sm">
                  <Link
                    to="/recruiter/vacancies/$vacancyId/rankings"
                    params={{ vacancyId: vac.vacancy_id }}
                  >
                    View rankings
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
