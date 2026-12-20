import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  LockKeyhole,
  MessageSquareCode,
  ShieldCheck,
} from "lucide-react";

import { AppShell } from "@/components/app/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { homePathForRole, useAuthStore } from "@/stores/authStore";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Blind Technical Hiring",
      "Evidence-first technical assessment and blind hiring platform.",
    ),
  component: LandingPage,
});

function LandingPage() {
  const session = useAuthStore((s) => s.session);

  return (
    <AppShell>
      <div className="space-y-16 sm:space-y-20">
        {/* Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 pt-2">
          <div className="space-y-6">
            <Badge
              variant="secondary"
              className="gap-1.5 px-3 py-1 text-xs font-medium text-primary"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Blind by default · Evidence required
            </Badge>

            <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl leading-[1.08]">
              Hire engineers by what they can prove, not where they studied.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Unseen Talent strips names, colleges, and employers from resumes, runs an adaptive
              debugging interview, and ties every rubric score to a verbatim quote from the
              candidate&apos;s own transcript.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {session ? (
                <Button asChild size="lg">
                  <Link to={homePathForRole(session.role)}>
                    Continue to dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link to="/register" search={{ role: "CANDIDATE" }}>
                      Get verified as a candidate
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="bg-card">
                    <Link to="/register" search={{ role: "RECRUITER" }}>
                      Hire blind talent
                    </Link>
                  </Button>
                </>
              )}
            </div>

            {!session && (
              <p className="text-xs text-muted-foreground">
                Already have an account?{" "}
                <Link to="/login" className="font-medium text-primary underline underline-offset-4">
                  Sign in
                </Link>
              </p>
            )}
          </div>

          {/* Evidence Dossier Comparison Card */}
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sample Blind Comparison
              </span>
              <Badge variant="outline" className="text-[11px] font-mono">
                Backend Track
              </Badge>
            </div>

            {/* Strong candidate */}
            <div className="rounded-xl border border-primary/25 bg-accent/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    CAND-7F3A9C
                  </span>
                  <Badge className="bg-primary text-primary-foreground text-[11px]">Clean</Badge>
                </div>
                <span className="font-mono text-sm font-bold text-primary tabular-nums">
                  10 / 12
                </span>
              </div>
              <p className="text-xs leading-relaxed text-foreground/85">
                &ldquo;
                <mark className="evidence-mark">
                  equality columns first, then the range or sort column, so index should be
                  (customer_id, status, created_at)
                </mark>
                &rdquo;
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded bg-card px-2 py-0.5 border border-border">
                  <CheckCircle2 className="h-3 w-3 text-primary" />
                  PostgreSQL Indexing: 3/3
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-card px-2 py-0.5 border border-border">
                  [INSTITUTION_REDACTED]
                </span>
              </div>
            </div>

            {/* Polished bluff */}
            <div className="rounded-xl border border-border bg-secondary/45 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-muted-foreground">
                    CAND-2B19E0
                  </span>
                  <Badge variant="outline" className="text-[11px]">
                    Needs Review
                  </Badge>
                </div>
                <span className="font-mono text-sm font-bold text-muted-foreground tabular-nums">
                  4 / 12
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                &ldquo;We should leverage best practices and add indexes on all columns involved for
                optimal scalability.&rdquo;
              </p>
              <p className="text-[11px] font-medium text-destructive">
                No column order, no plan reading, contradicted Turn 4 architecture.
              </p>
            </div>
          </div>
        </section>

        {/* Three-step workflow */}
        <section className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">How Unseen Talent works</h2>
            <p className="text-sm text-muted-foreground">
              Every step is designed to eliminate pedigree bias and unverified buzzwords.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <StepCard
              step="01"
              icon={<FileSearch className="h-5 w-5 text-primary" />}
              title="PII-Scrubbed Resume Dossier"
              description="Upload a PDF resume. Names, emails, colleges, and employer brands are redacted into an opaque handle before any recruiter sees your profile."
            />
            <StepCard
              step="02"
              icon={<MessageSquareCode className="h-5 w-5 text-primary" />}
              title="Adaptive Debugging Interview"
              description="Work through 5–8 realistic production scenarios with offline-safe drafts. Every rubric score (0–3) cites a verbatim line from your own answers."
            />
            <StepCard
              step="03"
              icon={<LockKeyhole className="h-5 w-5 text-primary" />}
              title="Audited Mutual Reveal"
              description="Recruiters shortlist by verified match scores and evidence drawers. Contact details unlock only after the candidate explicitly consents."
            />
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function StepCard({
  step,
  icon,
  title,
  description,
}: {
  step: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent">
          {icon}
        </span>
        <span className="font-mono text-xs font-semibold text-muted-foreground">{step}</span>
      </div>
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
