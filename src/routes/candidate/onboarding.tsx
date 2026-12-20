import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { TRACK_LABELS, TRACK_ORDER } from "@/lib/rubric";
import { isValidId, resolveEntityId } from "@/lib/vacancies";
import type {
  AssessmentSessionState,
  BlindProfileResponse,
  RoleTrack,
  StartAssessmentRequest,
} from "@/types/api";

export const Route = createFileRoute("/candidate/onboarding")({
  head: () => pageHead("Blind Profile", "Upload your resume and begin your verified assessment."),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState<BlindProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [track, setTrack] = useState<RoleTrack>("BACKEND");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<BlindProfileResponse>("/api/v1/resumes/me")
      .then((res) => {
        if (!active) return;
        setProfile(res);
        setTrack(res.primary_track);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setProfile(null);
        } else {
          setError(errorMessage(err, "Could not load your blind profile."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    if (selected && selected.size > 5 * 1024 * 1024) {
      setError("PDF file must be 5 MB or smaller.");
      setFile(null);
      return;
    }
    setError(null);
    setFile(selected);
  };

  const handleUpload = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Select a PDF resume to upload.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("primary_track", track);

    setUploading(true);
    try {
      const updated = await api.post<BlindProfileResponse>("/api/v1/resumes/upload", formData);
      setProfile(updated);
      setTrack(updated.primary_track);
      setFile(null);
      toast.success("Resume scrubbed and blind dossier updated.");
    } catch (err) {
      setError(errorMessage(err, "Failed to process resume. Please try a text-based PDF."));
    } finally {
      setUploading(false);
    }
  };

  const handleStartAssessment = async () => {
    setError(null);
    setStarting(true);
    try {
      const payload: StartAssessmentRequest = { role_track: track };
      const session = await api.post<AssessmentSessionState>("/api/v1/assessments/start", payload);
      const sessionId = resolveEntityId(
        session as unknown as Record<string, unknown>,
        "session_id",
      );
      if (!isValidId(sessionId)) {
        setError("Assessment session could not be initialized. Please try again.");
        return;
      }
      void navigate({
        to: "/candidate/assessment/$sessionId",
        params: { sessionId },
      });
    } catch (err) {
      setError(errorMessage(err, "Could not start assessment session."));
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
          Candidate Workspace
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Blind Profile &amp; Verification</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Upload your PDF resume so names, emails, colleges, and company brands are stripped before
          recruiters see your dossier. Then complete a short adaptive debugging interview.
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

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Left: Upload & Track Selection */}
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {profile ? "Replace resume" : "Step 1 — Upload resume PDF"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Text-based PDF, max 5 MB. Raw PDF is scheduled for auto-deletion after 90 days.
            </p>
          </div>

          <form onSubmit={(e) => void handleUpload(e)} className="space-y-5">
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-medium text-foreground">
                Primary engineering track
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {TRACK_ORDER.map((t) => (
                  <label
                    key={t}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      track === t
                        ? "border-primary bg-accent/60 text-accent-foreground"
                        : "border-border bg-card text-foreground hover:bg-secondary/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="primary_track"
                      value={t}
                      checked={track === t}
                      onChange={() => setTrack(t)}
                      className="accent-primary"
                    />
                    {TRACK_LABELS[t]}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-2">
              <label
                htmlFor="resume-pdf"
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-secondary/35 px-4 py-8 text-center transition-colors hover:border-primary/60 hover:bg-accent/25"
              >
                <FileUp className="h-6 w-6 text-primary" />
                <span className="text-sm font-medium text-foreground">
                  {file ? file.name : "Choose a PDF resume"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {file
                    ? `${(file.size / 1024).toFixed(1)} KB ready to scrub`
                    : "Names, institutions, emails, and phones will be redacted automatically"}
                </span>
                <input
                  id="resume-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <Button type="submit" disabled={uploading || !file} className="w-full h-11">
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scrubbing PII &amp; extracting claims…
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  {profile ? "Re-scrub & update blind dossier" : "Scrub PII & create blind profile"}
                </>
              )}
            </Button>
          </form>
        </section>

        {/* Right: Blind Profile Preview & Start Interview CTA */}
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking your blind dossier…
            </div>
          ) : profile ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold tracking-tight">
                      {profile.public_handle}
                    </span>
                    <Badge className="bg-primary text-primary-foreground text-[11px]">
                      {TRACK_LABELS[profile.primary_track]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Experience band:{" "}
                    <span className="font-mono font-medium text-foreground">
                      {(profile.blinded_claims_json?.experience_band ?? "").replaceAll("_", " ")}
                    </span>{" "}
                    · Scrubber {profile.scrubber_version}
                  </p>
                </div>

                <Badge variant="secondary" className="gap-1.5 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  {profile.blinded_claims_json?.redacted_entity_count ?? 0} identifiers redacted
                </Badge>
              </div>

              {(profile.extracted_skills ?? []).length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Extracted Technical Claims
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(profile.extracted_skills ?? []).map((skill) => (
                      <Badge key={skill} variant="outline" className="bg-secondary/40 text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Scrubbed Project Claims ({(profile.blinded_claims_json?.projects ?? []).length})
                </h3>
                {(profile.blinded_claims_json?.projects ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No project entries extracted yet. You can still start the technical interview.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(profile.blinded_claims_json?.projects ?? []).map((proj, idx) => (
                      <div
                        key={`${proj.project_label}-${idx}`}
                        className="rounded-xl border border-border bg-secondary/35 p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold">{proj.project_label}</h4>
                        </div>
                        <p className="text-xs leading-relaxed text-foreground/85">
                          {proj.architecture_summary}
                        </p>
                        {(proj.claimed_technologies ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {(proj.claimed_technologies ?? []).map((tech) => (
                              <span
                                key={tech}
                                className="rounded bg-card px-2 py-0.5 font-mono text-[11px] border border-border text-muted-foreground"
                              >
                                {tech}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  size="lg"
                  disabled={starting}
                  onClick={() => void handleStartAssessment()}
                  className="w-full h-12"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Starting adaptive interview…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Start Adaptive Technical Interview ({TRACK_LABELS[track]})
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[16rem] flex-col items-center justify-center gap-3 text-center px-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent">
                <ShieldCheck className="h-6 w-6 text-primary" />
              </div>
              <h2 className="text-base font-semibold">No blind profile yet</h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                Upload a PDF resume on the left to generate your anonymized engineering dossier and
                unlock the adaptive interview.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
