/**
 * Optional demo fixtures for `VITE_ENABLE_MOCKS=true`.
 * Matches the live backend API schema defined in `@/types/api`.
 */
import type {
  AssessmentSessionState,
  BlindProfileResponse,
  CandidateInviteItem,
  JdMockPrepPack,
  RankedCandidateRow,
  ScorecardReportResponse,
  TranscriptTurn,
  VacancyRecord,
} from "@/types/api";

export const DEMO_HANDLE = "CAND-7F3A9C";
export const DEMO_CANDIDATE_ID = "cand_7f3a9c";
export const DEMO_VACANCY_ID = "vac_backend_core_01";

export const DEMO_BLIND_PROFILE: BlindProfileResponse = {
  candidate_id: DEMO_CANDIDATE_ID,
  public_handle: DEMO_HANDLE,
  primary_track: "BACKEND",
  extracted_skills: ["PostgreSQL", "Go", "Connection Pooling", "EXPLAIN ANALYZE", "REST APIs"],
  blinded_claims_json: {
    experience_band: "1_3_YEARS",
    redacted_entity_count: 6,
    projects: [
      {
        project_label: "Billing Report Query Optimization",
        architecture_summary:
          "Reduced a report API from 6s to 20ms at [EMPLOYER_REDACTED] by replacing a sequential scan on 3M rows with an expression index on lower(email).",
        claimed_technologies: ["PostgreSQL", "Go", "EXPLAIN ANALYZE"],
        complexity_signals: ["CONCURRENT index creation", "Write-amplification check"],
      },
      {
        project_label: "Pool Saturation Mitigation",
        architecture_summary:
          "Introduced PgBouncer transaction pooling across 40 pods at [EMPLOYER_REDACTED], reducing peak DB connections from ~800 to 80.",
        claimed_technologies: ["PgBouncer", "PostgreSQL", "Kubernetes"],
        complexity_signals: ["Transaction pooling caveat audit", "Removed HTTP call inside TX"],
      },
    ],
  },
  scrubber_version: "scrubber-v2.1",
  updated_at: "2026-12-18T10:00:00.000Z",
};

const Q1_QUOTE =
  "equality columns first, then the range or sort column, so index should be (customer_id, status, created_at)";
const Q2_QUOTE =
  "40 pods into 20 connections is 800 possible, but max_connections is only 200, so the math itself fails";
const Q3_QUOTE =
  "inventory and order row stay in one transaction, payment is an external call so I use an outbox table and compensate if it fails";
const Q4_QUOTE = "low CPU with high p99 means the request is waiting, not working";

export const DEMO_TRANSCRIPT: TranscriptTurn[] = [
  {
    turn_index: 1,
    target_dimension: "fundamentals",
    difficulty_level: 1,
    question_text:
      "This query takes ~1.8s on a 3M row table:\n\n```sql\nSELECT * FROM orders\nWHERE customer_id = 48213 AND status = 'PENDING'\nORDER BY created_at DESC\nLIMIT 50;\n```\n\nWhich composite index would you create, in what column order, and why?",
    answer_text: `The rule I follow for composite B-tree indexes is ${Q1_QUOTE}. That removes the Sort node and stops early on LIMIT 50. For rare statuses, a partial index \`WHERE status = 'PENDING'\` is even smaller.`,
    response_latency_ms: 192000,
    created_at: "2026-12-18T10:05:00.000Z",
  },
  {
    turn_index: 2,
    target_dimension: "problem_solving_debugging",
    difficulty_level: 2,
    question_text:
      "At peak traffic PostgreSQL throws:\n\n```log\nFATAL: sorry, too many clients already\n```\n\nSetup: 40 app pods, pool size 20 each, `max_connections = 200`. What is happening and how do you fix it?",
    answer_text: `First, ${Q2_QUOTE}. Raising max_connections hurts via backend process memory and context switching. I put PgBouncer in transaction pooling mode keeping ~60–80 server connections and shrink each pod pool to 5.`,
    response_latency_ms: 215000,
    created_at: "2026-12-18T10:09:00.000Z",
  },
  {
    turn_index: 3,
    target_dimension: "system_tradeoffs",
    difficulty_level: 3,
    question_text:
      "Design place-order: create order row, decrement inventory, charge payment gateway. How do you coordinate failure without distributed locks?",
    answer_text: `For correctness, ${Q3_QUOTE}. The worker sends an idempotency key derived from order_id so retries never double-charge.`,
    response_latency_ms: 248000,
    created_at: "2026-12-18T10:14:00.000Z",
  },
  {
    turn_index: 4,
    target_dimension: "logic_clarity",
    difficulty_level: 2,
    question_text:
      "API p99 latency spikes from 80ms to 2.5s for 20 seconds every few minutes while app and DB CPU stay under 30%. How do you investigate?",
    answer_text: `My first inference is ${Q4_QUOTE}. I check if the spike is periodic (checkpoint, autovacuum, cron), inspect \`pg_stat_activity\` wait events and \`pg_blocking_pids\`, and monitor pending connection pool threads.`,
    response_latency_ms: 174000,
    created_at: "2026-12-18T10:18:00.000Z",
  },
];

export const DEMO_SCORECARD: ScorecardReportResponse = {
  scorecard_id: "sc_demo_7f3a9c",
  session_id: "sess_demo_7f3a9c",
  public_handle: DEMO_HANDLE,
  role_track: "BACKEND",
  canonical_total: 10,
  evaluations: [
    {
      dimension: "fundamentals",
      score: 3,
      cited_turn_index: 1,
      cited_evidence_quote: Q1_QUOTE,
      technical_justification:
        "Correctly applies composite B-tree column ordering and explains early stop under LIMIT 50 plus partial-index sizing.",
    },
    {
      dimension: "problem_solving_debugging",
      score: 3,
      cited_turn_index: 2,
      cited_evidence_quote: Q2_QUOTE,
      technical_justification:
        "Quantifies the capacity mismatch immediately before proposing PgBouncer transaction pooling.",
    },
    {
      dimension: "system_tradeoffs",
      score: 2,
      cited_turn_index: 3,
      cited_evidence_quote: Q3_QUOTE,
      technical_justification:
        "Uses a transactional outbox and idempotency key; scored Applied because late webhook success handling was not elaborated.",
    },
    {
      dimension: "logic_clarity",
      score: 2,
      cited_turn_index: 4,
      cited_evidence_quote: Q4_QUOTE,
      technical_justification:
        "Frames the waiting-vs-working hypothesis clearly and orders concrete checks.",
    },
  ],
  verified_skills: [
    { skill_tag: "PostgreSQL Indexing", verified_level: 3 },
    { skill_tag: "Connection Pooling", verified_level: 3 },
    { skill_tag: "Transactional Outbox", verified_level: 2 },
    { skill_tag: "Latency Diagnosis", verified_level: 2 },
  ],
  key_strengths: [
    "Reads execution plans and connection budgets quantitatively before proposing fixes.",
    "Distinguishes local DB transactions from external network side effects.",
  ],
  coaching_plan: {
    summary_encouragement:
      "Strong production intuition on database bottlenecks. Tightening distributed failure reconciliation will push you solidly into senior bands.",
    priority_gaps: [
      {
        target_dimension: "system_tradeoffs",
        observed_gap: "Late webhook success after timeout compensation was left unspecified.",
        rejection_risk_if_unfixed:
          "Senior backend panels routinely probe ambiguous payment timeouts; hand-waving triggers a mid-level downgrade.",
        concrete_practice_task:
          "Build a tiny outbox worker with SELECT ... FOR UPDATE SKIP LOCKED and simulate a 30s gateway timeout followed by a late success webhook.",
        estimated_hours: 3,
      },
      {
        target_dimension: "logic_clarity",
        observed_gap: "Checks are listed in sequence without stating what each result rules out.",
        rejection_risk_if_unfixed:
          "Debugging rubrics reward explicit hypothesis elimination over checklists.",
        concrete_practice_task:
          "Rewrite Turn 4 as a 3-row table: Hypothesis, Signal Checked, What It Rules Out.",
        estimated_hours: 1.5,
      },
    ],
    mock_drill_questions: [
      "Your worker restored inventory after a gateway timeout. 40 seconds later the webhook reports charge.succeeded. What happens next?",
      "Compare polling an outbox table every 500ms vs CDC from WAL with one concrete number on each side.",
    ],
  },
  grader_adapter_version: "rubric-grader-v1",
  created_at: "2026-12-18T10:25:00.000Z",
  turns: DEMO_TRANSCRIPT,
};

export const DEMO_VACANCY: VacancyRecord = {
  id: DEMO_VACANCY_ID,
  vacancy_id: DEMO_VACANCY_ID,
  company_name: "Kiranaloop",
  title: "Backend Engineer — Payments Platform",
  role_track: "BACKEND",
  must_have_skills: ["PostgreSQL", "Connection Pooling", "Idempotent APIs"],
  nice_to_have_skills: ["Go", "PgBouncer"],
  min_verified_total: 7,
  rubric_weights_json: {
    fundamentals: 0.25,
    problem_solving_debugging: 0.3,
    system_tradeoffs: 0.3,
    logic_clarity: 0.15,
  },
  alpha_rubric_weight: 0.65,
  blind_jd_summary:
    "Own order and payment consistency on PostgreSQL-backed services, run on-call latency debugging, and design safe idempotent retries.",
  created_at: "2026-12-16T08:00:00.000Z",
  shortlisted_count: 1,
  eligible_pool_count: 2,
};

export const DEMO_RANKED_ROWS: RankedCandidateRow[] = [
  {
    candidate_id: DEMO_CANDIDATE_ID,
    public_handle: DEMO_HANDLE,
    scorecard_id: "sc_demo_7f3a9c",
    final_match_score: 0.89,
    weighted_rubric_norm: 0.84,
    vector_similarity: 0.91,
    canonical_total: 10,
    dimension_scores: {
      fundamentals: 3,
      problem_solving_debugging: 3,
      system_tradeoffs: 2,
      logic_clarity: 2,
    },
    verified_must_haves: ["PostgreSQL", "Connection Pooling"],
    integrity_tier: "CLEAN",
    shortlist_status: "SHORTLISTED",
    jd_prep_unlocked: true,
  },
  {
    candidate_id: "cand_2b19e0",
    public_handle: "CAND-2B19E0",
    scorecard_id: "sc_demo_2b19e0",
    final_match_score: 0.42,
    weighted_rubric_norm: 0.33,
    vector_similarity: 0.58,
    canonical_total: 4,
    dimension_scores: {
      fundamentals: 1,
      problem_solving_debugging: 1,
      system_tradeoffs: 1,
      logic_clarity: 1,
    },
    verified_must_haves: [],
    integrity_tier: "REVIEW",
    shortlist_status: "RANKED",
    jd_prep_unlocked: false,
  },
];

export const DEMO_INVITES: CandidateInviteItem[] = [
  {
    invite_id: "inv_demo_01",
    vacancy_id: DEMO_VACANCY_ID,
    company_name: "Kiranaloop",
    vacancy_title: "Backend Engineer — Payments Platform",
    role_track: "BACKEND",
    final_match_score: 0.89,
    shortlist_status: "SHORTLISTED",
    jd_prep_unlocked: true,
    blind_jd_summary: DEMO_VACANCY.blind_jd_summary,
    invited_at: "2026-12-19T09:00:00.000Z",
  },
];

export const DEMO_PREP_PACK: JdMockPrepPack = {
  vacancy_id: DEMO_VACANCY_ID,
  company_name: "Kiranaloop",
  vacancy_title: "Backend Engineer — Payments Platform",
  role_track: "BACKEND",
  blind_jd_summary: DEMO_VACANCY.blind_jd_summary,
  focus_skills: ["Idempotent payment flows", "Late webhook reconciliation", "Lock diagnosis"],
  prompts: [
    {
      prompt_id: "p1",
      target_dimension: "system_tradeoffs",
      focus_skill: "Idempotent payment flows",
      scenario_question:
        "A customer taps Pay twice 300ms apart on a flaky network. How do you guarantee a single charge? Name the exact key and DB constraint.",
      what_strong_answers_cover: [
        "Order- or client-derived idempotency key forwarded to gateway",
        "Unique constraint / upsert returning the in-flight or settled result",
        "Explicit behavior for concurrent duplicate requests",
      ],
    },
    {
      prompt_id: "p2",
      target_dimension: "problem_solving_debugging",
      focus_skill: "Lock diagnosis",
      scenario_question:
        "Checkout p99 doubles every night at 02:00 for 10 minutes with no deploys. Walk through your first three checks and what each rules out.",
      what_strong_answers_cover: [
        "Scheduled jobs, backups, checkpoints, or autovacuum correlation",
        "pg_stat_activity wait events & pg_blocking_pids",
        "What each observation definitively rules out",
      ],
    },
  ],
};

export function createDemoSession(sessionId: string): AssessmentSessionState {
  return {
    session_id: sessionId,
    public_handle: DEMO_HANDLE,
    role_track: "BACKEND",
    status: "IN_PROGRESS",
    current_turn: 1,
    min_turns: 5,
    max_turns: 8,
    turns: [{ ...DEMO_TRANSCRIPT[0]!, answer_text: null }],
  };
}
