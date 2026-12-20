import type {
  AssessmentStatus,
  IntegrityTier,
  RoleTrack,
  RubricDimension,
  ShortlistStatus,
  TurnKind,
} from "@/types/api";

export const SCORE_LABELS = ["Unverified", "Surface", "Applied", "Production-Ready"] as const;

export function scoreLabel(score: number): string {
  return SCORE_LABELS[score] ?? "Unverified";
}

export const DIMENSION_ORDER: readonly RubricDimension[] = [
  "FUNDAMENTALS",
  "PROBLEM_SOLVING",
  "SYSTEM_TRADEOFFS",
  "LOGIC_CLARITY",
];

export const DIMENSION_LABELS: Record<RubricDimension, string> = {
  FUNDAMENTALS: "Fundamentals",
  PROBLEM_SOLVING: "Problem solving",
  SYSTEM_TRADEOFFS: "System trade-offs",
  LOGIC_CLARITY: "Logic clarity",
};

export const TRACK_ORDER: readonly RoleTrack[] = ["BACKEND", "FRONTEND", "DATA", "QA", "DEVOPS"];

export const TRACK_LABELS: Record<RoleTrack, string> = {
  BACKEND: "Backend",
  FRONTEND: "Frontend",
  DATA: "Data",
  QA: "QA",
  DEVOPS: "DevOps",
};

export const INTEGRITY_LABELS: Record<IntegrityTier, string> = {
  CLEAN: "Clean",
  REVIEW: "Needs review",
  FLAGGED_HIGH: "Flagged: high",
};

export const SHORTLIST_LABELS: Record<ShortlistStatus, string> = {
  NONE: "Not shortlisted",
  SHORTLISTED: "Shortlisted",
  INVITED: "Invited",
  REVEALED: "Contact revealed",
};

export const TURN_KIND_LABELS: Record<TurnKind, string> = {
  WARMUP: "Warm-up",
  DEEP_DEBUG: "Deep debugging",
  TRADEOFF: "Design trade-off",
  CONSISTENCY_CHECK: "Consistency check",
};

export const GRADING_STAGES: ReadonlyArray<{
  status: Exclude<AssessmentStatus, "IN_PROGRESS">;
  title: string;
  detail: string;
}> = [
  {
    status: "GRADING_QUEUED",
    title: "Queued for grading",
    detail: "Your transcript is locked and waiting for a grader.",
  },
  {
    status: "SCORING_RUBRIC",
    title: "Scoring the rubric",
    detail: "Each of the four dimensions gets a 0 to 3 score with a quoted line of evidence.",
  },
  {
    status: "GENERATING_COACH_PLAN",
    title: "Writing your coaching plan",
    detail: "Rejection risks, a 7-day plan and follow-up drills.",
  },
  { status: "COMPLETED", title: "Report ready", detail: "Opening your scorecard." },
];
