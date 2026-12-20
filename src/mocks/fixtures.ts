/**
 * Demo fixtures for the mock transport. Everything here is invented sample data.
 * Evidence quotes are interpolated into the answers so they stay verbatim.
 */
import type {
  BlindProfileResponse,
  CoachPlan,
  DimensionScoreEvidence,
  IntegrityTier,
  JdMockPrepResponse,
  RevealedContactInfo,
  RoleTrack,
  ShortlistStatus,
  TranscriptTurn,
  TurnKind,
  TurnTelemetrySnapshot,
  Vacancy,
} from "@/types/api";

export const STRONG_HANDLE = "CAND-7F3A9C";
export const BLUFF_HANDLE = "CAND-2B19E0";

/* ------------------------------------------------------------------ */
/* Question bank (BACKEND)                                             */
/* ------------------------------------------------------------------ */

export interface QuestionSpec {
  turn_index: number;
  kind: TurnKind;
  question_markdown: string;
}

export const BACKEND_QUESTION_BANK: QuestionSpec[] = [
  {
    turn_index: 1,
    kind: "WARMUP",
    question_markdown:
      "Tell us about one slow database query you fixed in a real project.\n\nWhat was slow, how did you find the cause, and what exactly did you change?",
  },
  {
    turn_index: 2,
    kind: "DEEP_DEBUG",
    question_markdown: [
      "This query takes about 1.8 seconds on a 3 million row table:",
      "```sql\nSELECT * FROM orders\nWHERE customer_id = 48213 AND status = 'PENDING'\nORDER BY created_at DESC\nLIMIT 50;\n```",
      "Here is the plan:",
      "```text\nSort  (actual time=1812.4..1812.5 rows=50 loops=1)\n  Sort Key: created_at DESC\n  ->  Seq Scan on orders  (actual time=0.03..1811.9 rows=5312 loops=1)\n        Filter: ((customer_id = 48213) AND (status = 'PENDING'))\n        Rows Removed by Filter: 2994688\nExecution Time: 1812.7 ms\n```",
      "Which index would you create, in which column order, and why?",
    ].join("\n\n"),
  },
  {
    turn_index: 3,
    kind: "DEEP_DEBUG",
    question_markdown: [
      "At peak traffic the service starts failing with these logs:",
      "```log\nFATAL: sorry, too many clients already\nFATAL: remaining connection slots are reserved for non-replication superuser connections\napp | HikariPool-1 - Connection is not available, request timed out after 30000ms\n```",
      "Setup: 40 application pods, each with a pool size of 20, and PostgreSQL `max_connections = 200`.",
      "What is happening, and how do you fix it?",
    ].join("\n\n"),
  },
  {
    turn_index: 4,
    kind: "TRADEOFF",
    question_markdown:
      'You are designing "place order" for an e-commerce backend. It must (a) create the order row, (b) decrement inventory, and (c) send a confirmation notification.\n\nWould you do this in one database transaction, or with events between services? State your choice and the main trade-off.',
  },
  {
    turn_index: 5,
    kind: "DEEP_DEBUG",
    question_markdown:
      "p99 latency on an API jumps from 80 ms to 2.5 s for about 20 seconds every few minutes. CPU on both the app and the database stays under 30%.\n\nWalk through, step by step, how you investigate.",
  },
  {
    turn_index: 6,
    kind: "CONSISTENCY_CHECK",
    question_markdown:
      'In Turn 4 you chose how to coordinate order creation and inventory.\n\nNow a payment charge through an external gateway must happen in the same "place order" flow. Using the design you chose in Turn 4, what happens if the payment fails after inventory was decremented? Does your Turn 4 choice still hold?',
  },
];

/* ------------------------------------------------------------------ */
/* Candidate fixtures                                                  */
/* ------------------------------------------------------------------ */

export interface CandidateFixture {
  candidate_handle: string;
  track: RoleTrack;
  canonical_total: number;
  integrity_tier: IntegrityTier;
  match_percent: Record<string, number>;
  profile: BlindProfileResponse;
  turns: TranscriptTurn[];
  dimensions: DimensionScoreEvidence[];
  verified_skill_tags: string[];
  coach_plan: CoachPlan;
  /** Never rendered until shortlist_status === "REVEALED". */
  contact: RevealedContactInfo;
}

function buildTurns(
  answers: string[],
  telemetry: TurnTelemetrySnapshot[],
  startIso: string,
): TranscriptTurn[] {
  const start = Date.parse(startIso);
  let elapsed = 0;
  return BACKEND_QUESTION_BANK.map((q, i) => {
    const t = telemetry[i] ?? {
      response_latency_ms: 0,
      paste_char_ratio: 0,
      paste_event_count: 0,
      tab_blur_count: 0,
    };
    elapsed += t.response_latency_ms;
    return {
      turn_index: q.turn_index,
      kind: q.kind,
      question_markdown: q.question_markdown,
      answer_text: answers[i] ?? "",
      answered_at: new Date(start + elapsed).toISOString(),
      telemetry: t,
    };
  });
}

/* ---------- CAND-7F3A9C: strong, vernacular, production-proven ---------- */

const S_FUNDAMENTALS =
  "equality columns first, then the range or sort column, so index should be (customer_id, status, created_at)";
const S_PROBLEM_SOLVING =
  "40 pods into 20 connection is 800 possible, but max_connections is only 200, so math itself is wrong";
const S_LOGIC_CLARITY = "low CPU with high p99 means request is waiting, not working";
const S_TRADEOFFS =
  "inventory and order row stay in one transaction, payment is outside call so I will use outbox table and compensate if it fails";

const strongAnswers: string[] = [
  "Last year in our billing service one report API was taking 6-7 seconds. I did not guess first. I opened pg_stat_statements and sorted by total time, one query was on top. Then I ran EXPLAIN (ANALYZE, BUFFERS) on it.\n\nPlanner was doing Seq Scan on around 30 lakh rows, because where clause had lower(email) but index was only on plain email column, so index was not usable. I created expression index on lower(email) with CREATE INDEX CONCURRENTLY so table is not locked, and query came to 15-20 ms.\n\nAfter that I checked insert time also, kyunki every index makes write little slow, but it was fine.",
  `Here problem is clear from Rows Removed by Filter, almost 30 lakh rows are read and thrown away to get 5 thousand. Single index on customer_id will help little but Sort will still happen.\n\nIn composite btree index the rule I follow is ${S_FUNDAMENTALS}. Then Postgres can go directly to that customer and status, and rows are already in created_at order, so Sort node will go away and with LIMIT 50 it stops early. Backward scan is ok for DESC.\n\nIf PENDING rows are very small part of table, partial index is even smaller:\n\n\`\`\`sql\nCREATE INDEX CONCURRENTLY idx_orders_pending\n  ON orders (customer_id, created_at)\n  WHERE status = 'PENDING';\n\`\`\`\n\nOne more thing, SELECT * means it still goes to heap for each row so index only scan will not come, but for 50 rows that is fine.`,
  `First thing, ${S_PROBLEM_SOLVING}. In normal time pods don't open all 20 so it works, at peak all pools grow and Postgres refuses.\n\nIncreasing max_connections to 1000 is not correct fix, because each connection is one backend process with own memory, and after some point context switching makes DB slower only.\n\nWhat I did in same type of issue: put PgBouncer in between in transaction pooling mode, pods connect to PgBouncer and it keeps only around 60-80 real connections to Postgres. Then I reduced pool size in each pod to 5, because most requests hold connection for few ms only.\n\nAlso I checked pg_stat_activity for "idle in transaction" sessions. We had one code path which opened transaction and then called external HTTP API, that was holding connection for seconds. I moved the HTTP call outside transaction.\n\nOne caution, in transaction pooling session level things like prepared statements and advisory locks can break, so we tested that before going live.`,
  "I will keep order row and inventory decrement in one database transaction in same service, because these two must be correct together, overselling is real money problem.\n\nFor decrement I will do `UPDATE inventory SET qty = qty - 1 WHERE sku = ? AND qty >= 1` and check affected rows, so no separate select and no race.\n\nNotification I will not put inside transaction. If SMS provider is slow my transaction stays open and holds locks. So notification goes as event after commit. Trade-off is user can get notification few seconds late, or twice sometimes, so consumer should be idempotent. That is acceptable, wrong inventory is not acceptable.",
  `My first thinking is ${S_LOGIC_CLARITY}. So I will look for where it is waiting.\n\nStep 1, I check if spike timing is regular, like every 5 minute. Then it is mostly some scheduled thing: checkpoint, autovacuum, cron job, or GC.\n\nStep 2, on DB side during spike I see pg_stat_activity with wait_event. If many sessions show Lock then I find blocker with pg_blocking_pids.\n\nStep 3, I check connection pool metrics in app, pending threads count, because if pool is exhausted requests sit in queue and CPU stays low.\n\nStep 4, check log_checkpoints and disk IO, sometimes checkpoint flush makes writes slow.\n\nIn our case it was a cron which did big UPDATE in one transaction and locked rows, we changed it to batches of 1000 with small sleep. I am not sure about GC part without seeing GC logs, so that I will confirm and not assume.`,
  `Yes my Turn 4 choice is same, I am not changing it. Here ${S_TRADEOFFS}.\n\nFlow: in transaction I create order as PENDING_PAYMENT, decrement inventory and write one row in outbox. After commit a worker reads outbox and calls gateway with idempotency key as order id, so retry will not double charge.\n\nIf payment fails or times out finally, worker runs compensation: mark order FAILED and add inventory back, again in one transaction. I cannot put gateway call inside DB transaction because it is network call and can take 30 sec, and DB cannot rollback money anyway.\n\nWeak point is for some seconds stock is reserved for order that may fail, so I will add expiry job for PENDING_PAYMENT older than 15 min. Exactly how gateway reports timeout I have not handled in production, I have only read about it.`,
];

const strongTelemetry: TurnTelemetrySnapshot[] = [
  { response_latency_ms: 214_000, paste_char_ratio: 0, paste_event_count: 0, tab_blur_count: 0 },
  { response_latency_ms: 338_000, paste_char_ratio: 0.08, paste_event_count: 1, tab_blur_count: 0 },
  { response_latency_ms: 401_000, paste_char_ratio: 0, paste_event_count: 0, tab_blur_count: 1 },
  { response_latency_ms: 262_000, paste_char_ratio: 0, paste_event_count: 0, tab_blur_count: 0 },
  { response_latency_ms: 377_000, paste_char_ratio: 0, paste_event_count: 0, tab_blur_count: 0 },
  { response_latency_ms: 425_000, paste_char_ratio: 0, paste_event_count: 0, tab_blur_count: 0 },
];

const strongCoachPlan: CoachPlan = {
  rejection_risk_if_unfixed: [
    'Distributed failure handling is read-about, not practised. You said yourself you have not handled gateway timeouts in production. Senior backend interviews probe exactly this, and "I have only read about it" usually ends the loop at mid-level.',
    "Your trade-off answers defend one option well but do not weigh a second one with numbers. Interviewers for system design rounds expect at least two alternatives compared on cost, latency and failure modes.",
  ],
  seven_day_tasks: [
    {
      id: "d1",
      day: 1,
      title: "Build a tiny outbox worker",
      detail:
        "One Postgres table, one worker that polls with SELECT ... FOR UPDATE SKIP LOCKED. Kill the worker mid-batch and prove no row is lost or sent twice.",
      estimated_hours: 3,
      dimension: "SYSTEM_TRADEOFFS",
    },
    {
      id: "d2",
      day: 2,
      title: "Simulate a payment gateway timeout",
      detail:
        "Mock a gateway that sometimes hangs for 30 seconds. Add an idempotency key and write down what your code does for timeout, late success and duplicate callback.",
      estimated_hours: 3,
      dimension: "SYSTEM_TRADEOFFS",
    },
    {
      id: "d3",
      day: 3,
      title: "Write the saga as a state table",
      detail:
        "List every order state, the event that moves it, and the compensation. One page. Practise explaining it aloud in under three minutes.",
      estimated_hours: 2,
      dimension: "LOGIC_CLARITY",
    },
    {
      id: "d4",
      day: 4,
      title: "Compare two designs with numbers",
      detail:
        "Outbox polling vs. logical replication (CDC). For each: added latency, moving parts, what breaks first. Three rows, two columns.",
      estimated_hours: 2,
      dimension: "SYSTEM_TRADEOFFS",
    },
    {
      id: "d5",
      day: 5,
      title: "Structure a debugging answer",
      detail:
        "Take your Turn 5 answer and rewrite it as: hypothesis, check, what the result would tell you. Record yourself answering in four minutes.",
      estimated_hours: 1.5,
      dimension: "LOGIC_CLARITY",
    },
    {
      id: "d6",
      day: 6,
      title: "Read GC logs once",
      detail:
        "Enable GC logging on any JVM service, trigger a full GC and find the pause in the log. You flagged this gap yourself in Turn 5.",
      estimated_hours: 2,
      dimension: "PROBLEM_SOLVING",
    },
    {
      id: "d7",
      day: 7,
      title: "Full mock: the three drills below",
      detail:
        "Answer all three follow-up drills in writing, with a 12-minute timer each. Then compare against your Day 3 state table.",
      estimated_hours: 2,
      dimension: "SYSTEM_TRADEOFFS",
    },
  ],
  follow_up_drills: [
    {
      id: "drill-1",
      title: "The late success",
      prompt_markdown:
        "Your worker marked an order `FAILED` after a gateway timeout and restored inventory. Forty seconds later the gateway webhook says the charge **succeeded**.\n\nWhat does your system do now, step by step?",
      targets: "SYSTEM_TRADEOFFS",
    },
    {
      id: "drill-2",
      title: "Two designs, one table",
      prompt_markdown:
        "Compare an outbox table polled every 500 ms with change-data-capture from the WAL. When would you pick each? Give one number for each side.",
      targets: "SYSTEM_TRADEOFFS",
    },
    {
      id: "drill-3",
      title: "Explain it in ninety seconds",
      prompt_markdown:
        "A teammate asks why `idle in transaction` sessions are dangerous. Explain it in five sentences, cause first, then effect.",
      targets: "LOGIC_CLARITY",
    },
  ],
};

export const STRONG_BACKEND_FIXTURE: CandidateFixture = {
  candidate_handle: STRONG_HANDLE,
  track: "BACKEND",
  canonical_total: 10,
  integrity_tier: "CLEAN",
  match_percent: { vac_payments: 91, vac_platform: 84 },
  profile: {
    candidate_handle: STRONG_HANDLE,
    primary_track: "BACKEND",
    scrubbed_claims: [
      {
        id: "c1",
        category: "EDUCATION",
        text: "B.Tech, Computer Science, [INSTITUTION_REDACTED], [GRADUATION_YEAR_REDACTED]",
      },
      {
        id: "c2",
        category: "EXPERIENCE",
        text: "3.5 years as backend engineer at [EMPLOYER_REDACTED], building Java / Spring Boot billing services on PostgreSQL 14",
      },
      {
        id: "c3",
        category: "PROJECT",
        text: "Cut a report API from about 6 s to 20 ms by replacing a sequential scan with an expression index",
      },
      {
        id: "c4",
        category: "PROJECT",
        text: "Introduced PgBouncer transaction pooling, reducing peak database connections from about 800 to 80",
      },
      {
        id: "c5",
        category: "PROJECT",
        text: "Rewrote a nightly bulk UPDATE into 1,000-row batches to remove recurring row-lock latency spikes",
      },
      {
        id: "c6",
        category: "CONTACT",
        text: "[NAME_REDACTED] · [EMAIL_REDACTED] · [PHONE_REDACTED] · [LOCATION_REDACTED]",
      },
    ],
    redaction_summary: { pii_fields_removed: 4, institutions_redacted: 2 },
    raw_pdf_expires_at: "",
    shortlist_status: "NONE",
  },
  turns: buildTurns(strongAnswers, strongTelemetry, "2026-12-14T09:30:00.000Z"),
  dimensions: [
    {
      dimension: "FUNDAMENTALS",
      score: 3,
      turn_index: 2,
      cited_evidence_quote: S_FUNDAMENTALS,
      technical_justification:
        "States the correct composite B-tree ordering rule and applies it to this exact query, then explains the consequence (Sort node removed, early stop under LIMIT) and offers a valid partial-index alternative plus the heap-fetch caveat for SELECT *.",
    },
    {
      dimension: "PROBLEM_SOLVING",
      score: 3,
      turn_index: 3,
      cited_evidence_quote: S_PROBLEM_SOLVING,
      technical_justification:
        "Quantifies the root cause from the given numbers before proposing anything, rejects the naive fix with a mechanism (per-connection backend processes), and describes a fix actually shipped: PgBouncer transaction pooling, smaller pools, and removing an HTTP call from inside a transaction.",
    },
    {
      dimension: "SYSTEM_TRADEOFFS",
      score: 2,
      turn_index: 6,
      cited_evidence_quote: S_TRADEOFFS,
      technical_justification:
        "Stays consistent with the Turn 4 choice and extends it correctly with an outbox, idempotency key and compensation. Scored Applied rather than Production-Ready because gateway timeout handling is acknowledged as untested in production and no alternative design is weighed.",
    },
    {
      dimension: "LOGIC_CLARITY",
      score: 2,
      turn_index: 5,
      cited_evidence_quote: S_LOGIC_CLARITY,
      technical_justification:
        "Opens with a correct inference that narrows the search space and follows an ordered investigation. Steps are listed but not tied to what each result would rule out, which keeps this at Applied. Language fluency was not considered.",
    },
  ],
  verified_skill_tags: [
    "PostgreSQL indexing",
    "EXPLAIN ANALYZE",
    "Connection pooling (PgBouncer)",
    "Lock diagnosis",
    "Transactional outbox",
  ],
  coach_plan: strongCoachPlan,
  contact: {
    full_name: "Deepak Kushwaha",
    email: "deepak.kushwaha@example.com",
    phone: "+91 90000 00000",
    location: "Gorakhpur, Uttar Pradesh",
  },
};

/* ---------- CAND-2B19E0: polished, fluent, unverified ---------- */

const B_FUNDAMENTALS =
  "we should add indexes on all the columns involved to ensure optimal performance";
const B_PROBLEM_SOLVING =
  "the best practice here is to scale the database vertically and increase max_connections";
const B_LOGIC_CLARITY = "I would leverage our observability stack to identify the bottleneck";
const B_TRADEOFFS =
  "we would simply wrap inventory, payment and order creation in a single distributed ACID transaction";

const bluffAnswers: string[] = [
  "Performance optimisation has always been a core part of my engineering philosophy. In my previous role I drove a company-wide initiative to improve query performance across our microservices ecosystem. By adopting a holistic, data-driven approach and leveraging industry best practices such as caching, horizontal scaling and query optimisation, we achieved a dramatic improvement in response times and significantly enhanced the end-user experience.",
  `Looking at this execution plan, it is evident that the query is not fully optimised. In a modern cloud-native architecture, ${B_FUNDAMENTALS}. Indexes are a powerful tool for accelerating read-heavy workloads. Additionally, I would consider introducing a caching layer such as Redis and potentially migrating to a NoSQL solution for better scalability.`,
  `This is a classic scalability challenge that many high-growth organisations face. In my view ${B_PROBLEM_SOLVING}. Modern managed databases make this seamless. We could also leverage auto-scaling and a service mesh to ensure resilience, and adopt a microservices-first strategy so that each service owns its own data.`,
  "I would strongly advocate for a fully event-driven microservices architecture with eventual consistency and no shared database transactions between services. Each service publishes domain events to Kafka and reacts asynchronously. This maximises decoupling, scalability and team autonomy, which are the pillars of a modern distributed system.",
  `Latency spikes are a common symptom in distributed systems. ${B_LOGIC_CLARITY}, using dashboards, distributed tracing and APM tooling. Once the bottleneck is identified, we can apply the appropriate optimisation, for example scaling out the service or tuning the configuration, and then monitor the results to ensure continuous improvement.`,
  `Great question. To guarantee data integrity in this flow, ${B_TRADEOFFS}. This ensures that either everything succeeds or everything is rolled back, giving us strong consistency across the services while preserving the benefits of our microservices architecture.`,
];

const bluffTelemetry: TurnTelemetrySnapshot[] = [
  { response_latency_ms: 96_000, paste_char_ratio: 0.71, paste_event_count: 2, tab_blur_count: 2 },
  { response_latency_ms: 74_000, paste_char_ratio: 0.83, paste_event_count: 1, tab_blur_count: 3 },
  { response_latency_ms: 81_000, paste_char_ratio: 0.9, paste_event_count: 1, tab_blur_count: 2 },
  { response_latency_ms: 58_000, paste_char_ratio: 0.64, paste_event_count: 1, tab_blur_count: 1 },
  { response_latency_ms: 67_000, paste_char_ratio: 0.88, paste_event_count: 2, tab_blur_count: 3 },
  { response_latency_ms: 49_000, paste_char_ratio: 0.76, paste_event_count: 1, tab_blur_count: 2 },
];

export const BLUFF_BACKEND_FIXTURE: CandidateFixture = {
  candidate_handle: BLUFF_HANDLE,
  track: "BACKEND",
  canonical_total: 4,
  integrity_tier: "REVIEW",
  match_percent: { vac_payments: 38, vac_platform: 33 },
  profile: {
    candidate_handle: BLUFF_HANDLE,
    primary_track: "BACKEND",
    scrubbed_claims: [
      {
        id: "c1",
        category: "EDUCATION",
        text: "M.Tech, Software Systems, [INSTITUTION_REDACTED], [GRADUATION_YEAR_REDACTED]",
      },
      {
        id: "c2",
        category: "EXPERIENCE",
        text: '5 years as senior software engineer at [EMPLOYER_REDACTED], "architecting scalable cloud-native microservices"',
      },
      {
        id: "c3",
        category: "PROJECT",
        text: '"Spearheaded a company-wide performance initiative leveraging industry best practices"',
      },
      {
        id: "c4",
        category: "CONTACT",
        text: "[NAME_REDACTED] · [EMAIL_REDACTED] · [PHONE_REDACTED] · [LOCATION_REDACTED]",
      },
    ],
    redaction_summary: { pii_fields_removed: 4, institutions_redacted: 2 },
    raw_pdf_expires_at: "",
    shortlist_status: "NONE",
  },
  turns: buildTurns(bluffAnswers, bluffTelemetry, "2026-12-15T14:05:00.000Z"),
  dimensions: [
    {
      dimension: "FUNDAMENTALS",
      score: 1,
      turn_index: 2,
      cited_evidence_quote: B_FUNDAMENTALS,
      technical_justification:
        "Names indexing but gives no column order, no reference to the Seq Scan or the 2.99M filtered rows in the plan, and no mechanism. Suggesting Redis and NoSQL does not address the question asked.",
    },
    {
      dimension: "PROBLEM_SOLVING",
      score: 1,
      turn_index: 3,
      cited_evidence_quote: B_PROBLEM_SOLVING,
      technical_justification:
        "Never computes 40 x 20 against max_connections = 200, so the root cause is not identified. The proposed fix raises the limit without discussing per-connection cost or pooling.",
    },
    {
      dimension: "SYSTEM_TRADEOFFS",
      score: 1,
      turn_index: 6,
      cited_evidence_quote: B_TRADEOFFS,
      technical_justification:
        'Contradicts Turn 4, where the candidate chose "no shared database transactions between services". A single ACID transaction spanning services and an external gateway is not available in that design, and the failure case in the question is not addressed.',
    },
    {
      dimension: "LOGIC_CLARITY",
      score: 1,
      turn_index: 5,
      cited_evidence_quote: B_LOGIC_CLARITY,
      technical_justification:
        'Describes tooling categories rather than steps. No hypothesis follows from "CPU under 30%", and nothing states what would be checked first or what a result would mean.',
    },
  ],
  verified_skill_tags: [],
  coach_plan: {
    rejection_risk_if_unfixed: [
      "Answers name technologies without mechanisms. When a plan or log is shown, interviewers expect you to read it line by line; skipping it reads as not having done the work.",
      "The Turn 6 answer contradicts the Turn 4 design. Inconsistent architecture choices are one of the most common reasons for a no-hire in system design rounds.",
    ],
    seven_day_tasks: [
      {
        id: "d1",
        day: 1,
        title: "Read one EXPLAIN ANALYZE plan aloud",
        detail: "Take the Turn 2 plan and write one sentence per line of it.",
        estimated_hours: 2,
        dimension: "FUNDAMENTALS",
      },
      {
        id: "d2",
        day: 2,
        title: "Build and break a composite index",
        detail: "Create (a, b, c), then query on b alone and observe the plan.",
        estimated_hours: 3,
        dimension: "FUNDAMENTALS",
      },
      {
        id: "d3",
        day: 3,
        title: "Exhaust a connection pool on purpose",
        detail: "Run 10 clients with pool size 20 against max_connections = 50.",
        estimated_hours: 3,
        dimension: "PROBLEM_SOLVING",
      },
      {
        id: "d4",
        day: 4,
        title: "Write a debugging answer as hypothesis, check, result",
        detail: "Redo Turn 5 with three concrete checks and what each rules out.",
        estimated_hours: 2,
        dimension: "LOGIC_CLARITY",
      },
      {
        id: "d5",
        day: 5,
        title: "Draw the place-order flow with failure arrows",
        detail: "Mark where each step can fail and what state is left behind.",
        estimated_hours: 2,
        dimension: "SYSTEM_TRADEOFFS",
      },
      {
        id: "d6",
        day: 6,
        title: "Reconcile Turn 4 and Turn 6",
        detail: "Pick one design and rewrite both answers so they agree.",
        estimated_hours: 2,
        dimension: "SYSTEM_TRADEOFFS",
      },
      {
        id: "d7",
        day: 7,
        title: "Timed rewrite of all six answers",
        detail: "No pasted text. Ten minutes per answer.",
        estimated_hours: 1,
        dimension: "LOGIC_CLARITY",
      },
    ],
    follow_up_drills: [
      {
        id: "drill-1",
        title: "Read the plan",
        prompt_markdown:
          "In the Turn 2 plan, what does `Rows Removed by Filter: 2994688` tell you, in one sentence?",
        targets: "FUNDAMENTALS",
      },
      {
        id: "drill-2",
        title: "Do the arithmetic",
        prompt_markdown:
          "40 pods, pool size 20, `max_connections = 200`. What is the worst case, and why does it only show at peak?",
        targets: "PROBLEM_SOLVING",
      },
    ],
  },
  contact: {
    full_name: "Arnav Malhotra",
    email: "arnav.malhotra@example.com",
    phone: "+91 90000 00001",
    location: "Bengaluru, Karnataka",
  },
};

export const CANDIDATE_FIXTURES: Record<string, CandidateFixture> = {
  [STRONG_HANDLE]: STRONG_BACKEND_FIXTURE,
  [BLUFF_HANDLE]: BLUFF_BACKEND_FIXTURE,
};

/* ------------------------------------------------------------------ */
/* Vacancies, seeded shortlist state, JD prep                          */
/* ------------------------------------------------------------------ */

export const VACANCY_FIXTURES: Vacancy[] = [
  {
    vacancy_id: "vac_payments",
    company_name: "Kiranaloop",
    title: "Backend Engineer, Payments Platform",
    track: "BACKEND",
    jd_summary:
      "Own the order and payment path for a grocery marketplace: PostgreSQL-backed services, idempotent payment flows, and on-call for latency regressions.",
    must_have_skills: ["PostgreSQL", "Idempotent payment flows", "Production debugging"],
    min_canonical_total: 8,
  },
  {
    vacancy_id: "vac_platform",
    company_name: "Ferrolane Systems",
    title: "Platform Engineer (PostgreSQL)",
    track: "BACKEND",
    jd_summary:
      "Run shared PostgreSQL infrastructure for 30 product teams: pooling, replication, query reviews and capacity planning.",
    must_have_skills: ["Connection pooling", "Query plans", "Replication"],
    min_canonical_total: 8,
  },
];

export interface ShortlistEntry {
  status: ShortlistStatus;
  reveal_requested: boolean;
}

export const shortlistKey = (vacancyId: string, handle: string): string => `${vacancyId}:${handle}`;

export function seedShortlist(): Record<string, ShortlistEntry> {
  return {
    [shortlistKey("vac_payments", STRONG_HANDLE)]: { status: "INVITED", reveal_requested: true },
    [shortlistKey("vac_platform", STRONG_HANDLE)]: {
      status: "SHORTLISTED",
      reveal_requested: false,
    },
  };
}

export const JD_PREP_FIXTURES: Record<string, Omit<JdMockPrepResponse, "vacancy">> = {
  vac_payments: {
    focus_areas: [
      "Idempotency and retries in payment flows",
      "Compensation when an external call fails",
      "Latency debugging under on-call pressure",
    ],
    questions: [
      {
        id: "p1",
        jd_requirement: "Idempotent payment flows",
        prompt_markdown:
          "A customer taps **Pay** twice on a slow network. Both requests reach your service 300 ms apart.\n\nHow do you make sure they are charged once? Name the key you use and where it is stored.",
        strong_answer_covers: [
          "A client- or order-derived idempotency key, sent to the gateway",
          "A unique constraint or upsert so the second request finds the first",
          "What the second request returns to the client",
        ],
      },
      {
        id: "p2",
        jd_requirement: "Compensation when an external call fails",
        prompt_markdown:
          'Your gateway call timed out, so you restored inventory. Later this webhook arrives:\n\n```json\n{ "order_id": "ord_8841", "event": "charge.succeeded", "amount": 124900 }\n```\n\nWhat does your service do?',
        strong_answer_covers: [
          "Treats the webhook as the source of truth for money movement",
          "Either re-reserves stock or refunds, with a stated rule for choosing",
          "Makes the webhook handler idempotent",
        ],
      },
      {
        id: "p3",
        jd_requirement: "Production debugging",
        prompt_markdown:
          "Checkout p99 doubles every day at 02:00 for ten minutes. Nothing is deployed at that time.\n\nWhat are your first three checks, in order, and what would each one rule out?",
        strong_answer_covers: [
          "Scheduled work: backups, cron jobs, autovacuum, checkpoints",
          "Lock waits via pg_stat_activity / pg_blocking_pids",
          "States what each result rules out, not only what to look at",
        ],
      },
    ],
  },
  vac_platform: {
    focus_areas: ["Pooling modes and their limits", "Reviewing query plans for other teams"],
    questions: [
      {
        id: "p1",
        jd_requirement: "Connection pooling",
        prompt_markdown:
          "A team wants to move from session pooling to transaction pooling in PgBouncer. What can break for them, and how would you find out before the switch?",
        strong_answer_covers: [
          "Session state: prepared statements, advisory locks, SET, temp tables",
          "A way to detect usage before migrating",
          "A rollback plan",
        ],
      },
      {
        id: "p2",
        jd_requirement: "Query plans",
        prompt_markdown:
          "A team sends you a plan with `Rows Removed by Filter: 2994688` and asks for more CPU. What do you reply?",
        strong_answer_covers: [
          "Reads the plan: the filter discards almost every row",
          "Proposes an index with a column order and a reason",
          "Explains why more CPU does not fix it",
        ],
      },
    ],
  },
};
