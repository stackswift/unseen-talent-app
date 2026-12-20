import type {
  CandidateInviteItem,
  JdMockPrepPack,
  JdPrepAttemptFeedback,
  RubricScore,
} from "@/types/api";

/**
 * Generates a structured JD-specific prep pack from an invite's blind JD summary
 * when `/api/v1/prep/:vacancyId` is not available on the gateway.
 */
export function synthesizePrepPackFromInvite(invite: CandidateInviteItem): JdMockPrepPack {
  const skills = inferSkills(invite.blind_jd_summary, invite.role_track);
  return {
    vacancy_id: invite.vacancy_id,
    company_name: invite.company_name,
    vacancy_title: invite.vacancy_title,
    role_track: invite.role_track,
    blind_jd_summary: invite.blind_jd_summary,
    focus_skills: skills,
    prompts: [
      {
        prompt_id: "jd-1",
        target_dimension: "system_tradeoffs",
        focus_skill: skills[0] ?? "System Reliability",
        scenario_question: `For "${invite.vacancy_title}", walk through a critical failure mode implied by this role:\n\n> ${invite.blind_jd_summary}\n\nWhat invariant must never break, and what trade-off does your design accept to protect it?`,
        what_strong_answers_cover: [
          "Names a concrete failure window (timeout, duplicate delivery, partial write, or stale cache)",
          "Explains the exact mechanism protecting correctness (idempotency key, constraint, transaction, or lease)",
          "States one measurable downside of the chosen approach",
        ],
      },
      {
        prompt_id: "jd-2",
        target_dimension: "problem_solving_debugging",
        focus_skill: skills[1] ?? "Production Debugging",
        scenario_question:
          "p99 latency spikes 10x during peak traffic while CPU stays under 35%. Give your first three diagnostic steps in order, and state what each check would rule out.",
        what_strong_answers_cover: [
          "Forms an explicit waiting-vs-working hypothesis before naming tools",
          "Checks lock contention, pool saturation, and periodic background work",
          "States what a negative or positive reading rules out",
        ],
      },
      {
        prompt_id: "jd-3",
        target_dimension: "fundamentals",
        focus_skill: skills[2] ?? "Data & Contracts",
        scenario_question:
          "Describe one concrete data structure, index, or API contract choice you would ship on day one for this team and how you would verify it in production.",
        what_strong_answers_cover: [
          "Specifies exact columns, keys, or schema constraints",
          "Mentions rollback or zero-downtime rollout safety",
          "Defines the exact metric confirming improvement",
        ],
      },
    ],
  };
}

function inferSkills(summary: string, track: string): string[] {
  const candidates = [
    ["postgres", "PostgreSQL"],
    ["sql", "SQL & Query Plans"],
    ["idempoten", "Idempotent APIs"],
    ["payment", "Payment Reliability"],
    ["queue", "Async Queues"],
    ["cache", "Caching & Consistency"],
    ["redis", "Redis"],
    ["latency", "Latency Debugging"],
    ["react", "React Architecture"],
    ["typescript", "TypeScript"],
    ["kubernetes", "Kubernetes"],
    ["docker", "Containers"],
    ["ci/cd", "CI/CD Pipelines"],
    ["pipeline", "Data Pipelines"],
    ["test", "Automated Testing"],
  ] as const;

  const lower = summary.toLowerCase();
  const matched = candidates.filter(([needle]) => lower.includes(needle)).map(([, label]) => label);
  if (matched.length >= 3) return matched.slice(0, 4);
  return [...matched, `${track} Fundamentals`, "Production Debugging", "System Trade-offs"].slice(
    0,
    3,
  );
}

/** Local rubric heuristic used when the live gateway does not expose `/api/v1/prep/:id/attempt`. */
export function evaluatePrepLocally(promptId: string, answer: string): JdPrepAttemptFeedback {
  const trimmed = answer.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const hasMechanism =
    /idempoten|constraint|unique|transaction|index|outbox|lock|timeout|retry|rollback|lease|metric|p99|explain/i.test(
      trimmed,
    );
  const hasTradeoff =
    /trade-?off|downside|cost|instead|alternatively|versus|vs\.?|however|risk/i.test(trimmed);

  let estimated_band: RubricScore = 0;
  if (wordCount >= 60 && hasMechanism && hasTradeoff) estimated_band = 3;
  else if (wordCount >= 30 && hasMechanism) estimated_band = 2;
  else if (wordCount >= 12) estimated_band = 1;

  return {
    prompt_id: promptId,
    estimated_band,
    strengths_noted: [
      ...(hasMechanism
        ? ["Named concrete engineering mechanisms rather than vague best practices."]
        : ["Established an initial direction for the scenario."]),
      ...(hasTradeoff ? ["Explicitly acknowledged a trade-off or failure risk."] : []),
    ],
    missing_mechanisms: [
      ...(!hasMechanism
        ? ["Name the exact primitive (unique constraint, index order, lock, or idempotency key)."]
        : []),
      ...(!hasTradeoff
        ? ["State one explicit downside or failure case your chosen approach accepts."]
        : []),
      ...(estimated_band >= 3
        ? ["Verify your explanation can be delivered clearly in under 90 seconds."]
        : []),
    ],
    refined_hint:
      "Hiring panels grade hardest on the gap between a database commit and an external network call.",
  };
}
