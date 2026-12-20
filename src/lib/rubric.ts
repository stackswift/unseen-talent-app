import type {
  GradingStage,
  IntegrityTier,
  RoleTrack,
  RubricDimension,
  RubricWeightsMap,
  ShortlistStatus,
} from "@/types/api";

export const SCORE_LABELS = ["Unverified", "Surface", "Applied", "Production-Ready"] as const;

export function scoreLabel(score: number): string {
  return SCORE_LABELS[score] ?? "Unverified";
}

export const DIMENSION_ORDER: readonly RubricDimension[] = [
  "fundamentals",
  "problem_solving_debugging",
  "system_tradeoffs",
  "logic_clarity",
];

export const DIMENSION_LABELS: Record<RubricDimension, string> = {
  fundamentals: "Fundamentals",
  problem_solving_debugging: "Problem Solving & Debugging",
  system_tradeoffs: "System Trade-offs",
  logic_clarity: "Logic Clarity",
};

export const DIMENSION_SHORT_LABELS: Record<RubricDimension, string> = {
  fundamentals: "Fund.",
  problem_solving_debugging: "Debug",
  system_tradeoffs: "Trade-off",
  logic_clarity: "Clarity",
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
  REVIEW: "Needs Review",
  FLAGGED_HIGH: "Flagged High",
};

export const SHORTLIST_LABELS: Record<ShortlistStatus, string> = {
  RANKED: "Ranked",
  SHORTLISTED: "Shortlisted",
  CANDIDATE_ACCEPTED: "Accepted",
  REVEALED: "Contact Revealed",
  REJECTED: "Not Selected",
};

export const GRADING_STAGE_ORDER: ReadonlyArray<{
  stage: Exclude<GradingStage, "FAILED">;
  title: string;
  detail: string;
}> = [
  {
    stage: "GRADING_QUEUED",
    title: "Transcript sealed & queued",
    detail: "Your answers are locked and awaiting blind rubric evaluation.",
  },
  {
    stage: "SCORING_RUBRIC",
    title: "Scoring four technical dimensions",
    detail: "Evaluating Fundamentals, Debugging, System Trade-offs, and Logic Clarity (0–3).",
  },
  {
    stage: "VERIFYING_EVIDENCE",
    title: "Verifying verbatim transcript quotes",
    detail: "Checking every claimed score against an exact substring of your own answer.",
  },
  {
    stage: "GENERATING_COACH_PLAN",
    title: "Building your coaching roadmap",
    detail: "Summarizing rejection risks, practice tasks, and targeted follow-up drills.",
  },
  {
    stage: "COMPLETED",
    title: "Scorecard ready",
    detail: "Opening your verified dossier and learning plan.",
  },
];

export const DEFAULT_RUBRIC_WEIGHTS: RubricWeightsMap = {
  fundamentals: 0.25,
  problem_solving_debugging: 0.25,
  system_tradeoffs: 0.25,
  logic_clarity: 0.25,
};

export const WEIGHT_PRESETS: Record<string, { label: string; weights: RubricWeightsMap }> = {
  balanced: {
    label: "Balanced",
    weights: {
      fundamentals: 0.25,
      problem_solving_debugging: 0.25,
      system_tradeoffs: 0.25,
      logic_clarity: 0.25,
    },
  },
  systems: {
    label: "Systems Heavy",
    weights: {
      fundamentals: 0.2,
      problem_solving_debugging: 0.25,
      system_tradeoffs: 0.4,
      logic_clarity: 0.15,
    },
  },
  debugging: {
    label: "Debugging Heavy",
    weights: {
      fundamentals: 0.25,
      problem_solving_debugging: 0.4,
      system_tradeoffs: 0.2,
      logic_clarity: 0.15,
    },
  },
};

/**
 * Rebalance all 4 rubric weights when one slider moves so the sum stays exactly 1.00.
 */
export function rebalanceWeights(
  current: RubricWeightsMap,
  changedKey: RubricDimension,
  rawNext: number,
): RubricWeightsMap {
  const clamped = Math.min(0.85, Math.max(0.05, Math.round(rawNext * 100) / 100));
  const others = DIMENSION_ORDER.filter((k) => k !== changedKey);
  const remaining = Math.max(0, 1 - clamped);
  const otherSum = others.reduce((sum, k) => sum + current[k], 0);

  const next: RubricWeightsMap = { ...current, [changedKey]: clamped };
  let assigned = clamped;

  others.forEach((k, idx) => {
    if (idx === others.length - 1) {
      next[k] = Math.max(0, Math.round((1 - assigned) * 100) / 100);
    } else {
      const share = otherSum > 0 ? current[k] / otherSum : 1 / others.length;
      const val = Math.round(remaining * share * 100) / 100;
      next[k] = val;
      assigned += val;
    }
  });

  return next;
}

export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
