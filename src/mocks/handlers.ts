/**
 * Stateful in-browser mock transport for `/api/v1/*`.
 * Shape-compatible with `fetch`, so apiClient and sseClient run the same code path
 * against it as against a real backend. State is kept in memory and mirrored to
 * localStorage so a page reload does not lose the demo session.
 */
import {
  BACKEND_QUESTION_BANK,
  CANDIDATE_FIXTURES,
  JD_PREP_FIXTURES,
  STRONG_BACKEND_FIXTURE,
  STRONG_HANDLE,
  VACANCY_FIXTURES,
  seedShortlist,
  shortlistKey,
  type ShortlistEntry,
} from "@/mocks/fixtures";
import type {
  ApiErrorBody,
  AssessmentSSEEvent,
  AssessmentSessionState,
  AssessmentStatus,
  AssessmentStatusResponse,
  AuthResponse,
  BlindProfileResponse,
  CandidateInvite,
  DimensionScoreEvidence,
  DraftPayload,
  DraftResponse,
  IntegrityTier,
  JdMockPrepResponse,
  LatestAssessmentResponse,
  RankedCandidateRow,
  ResumeProcessingStage,
  ResumeStatusResponse,
  ResumeUploadResponse,
  RoleTrack,
  RubricDimension,
  RubricScore,
  ScorecardReportResponse,
  SubmitTurnResponse,
  TranscriptTurn,
  TurnTelemetrySnapshot,
  UserRole,
} from "@/types/api";

export const MIN_TURNS = 5;
export const MAX_TURNS = 8;
export const MIN_ANSWER_CHARS = 20;

const DB_KEY = "unseen_mock_db_v1";
/** Set localStorage["unseen_mock_sse"] = "stall" to make the mock stream go silent (tests the polling fallback). */
const SSE_FLAG_KEY = "unseen_mock_sse";
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

interface MockSession {
  session_id: string;
  candidate_handle: string;
  track: RoleTrack;
  turns: TranscriptTurn[];
  completed: boolean;
  grading_started_at: number | null;
}

interface MockDb {
  profile: { primary_track: RoleTrack | null; uploaded_at: number } | null;
  uploads: Record<string, number>;
  sessions: Record<string, MockSession>;
  latest_session_id: string | null;
  drafts: Record<string, DraftPayload>;
  shortlist: Record<string, ShortlistEntry>;
}

function freshDb(): MockDb {
  return {
    profile: null,
    uploads: {},
    sessions: {},
    latest_session_id: null,
    drafts: {},
    shortlist: seedShortlist(),
  };
}

let db: MockDb | null = null;

function getDb(): MockDb {
  if (db) return db;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(DB_KEY) : null;
    db = raw ? { ...freshDb(), ...(JSON.parse(raw) as Partial<MockDb>) } : freshDb();
  } catch {
    db = freshDb();
  }
  return db;
}

function saveDb(): void {
  try {
    if (db && typeof localStorage !== "undefined") localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // storage full or unavailable: the in-memory copy still works for this tab
  }
}

/** Test helper: wipe all mock state. */
export function resetMockDb(): void {
  db = freshDb();
  saveDb();
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fail(status: number, code: string, message: string): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return json(status, body);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ROLES: readonly UserRole[] = ["CANDIDATE", "RECRUITER"];
const TRACKS: readonly RoleTrack[] = ["BACKEND", "FRONTEND", "DATA", "QA", "DEVOPS"];

function asRole(value: unknown): UserRole | null {
  return ROLES.find((r) => r === value) ?? null;
}

function issueTokens(role: UserRole): AuthResponse {
  const stamp = Date.now().toString(36);
  return {
    access_token: `mock.${role}.${stamp}`,
    refresh_token: `mock-refresh.${role}.${stamp}`,
    user: {
      id: role === "CANDIDATE" ? "usr_candidate_demo" : "usr_recruiter_demo",
      role,
      candidate_handle: role === "CANDIDATE" ? STRONG_HANDLE : null,
    },
  };
}

function roleFromAuthHeader(headers: Headers): UserRole | null {
  const match = /^Bearer mock\.(CANDIDATE|RECRUITER)\./.exec(headers.get("Authorization") ?? "");
  return match ? asRole(match[1]) : null;
}

export function statusOf(session: MockSession, now: number = Date.now()): AssessmentStatus {
  if (!session.completed || session.grading_started_at === null) return "IN_PROGRESS";
  const elapsed = now - session.grading_started_at;
  if (elapsed < 1500) return "GRADING_QUEUED";
  if (elapsed < 4000) return "SCORING_RUBRIC";
  if (elapsed < 6500) return "GENERATING_COACH_PLAN";
  return "COMPLETED";
}

function toState(session: MockSession): AssessmentSessionState {
  const answered = session.turns.filter((t) => t.answer_text !== null).length;
  const current = session.completed ? answered : answered + 1;
  return {
    session_id: session.session_id,
    candidate_handle: session.candidate_handle,
    track: session.track,
    status: statusOf(session),
    current_turn: current,
    min_turns: MIN_TURNS,
    max_turns: MAX_TURNS,
    can_finish: !session.completed && current >= MIN_TURNS,
    turns: session.turns,
  };
}

function questionTurn(index: number): TranscriptTurn | null {
  const spec = BACKEND_QUESTION_BANK.find((q) => q.turn_index === index);
  if (!spec) return null;
  return {
    turn_index: spec.turn_index,
    kind: spec.kind,
    question_markdown: spec.question_markdown,
    answer_text: null,
    answered_at: null,
    telemetry: null,
  };
}

function parseTelemetry(value: unknown): TurnTelemetrySnapshot {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const src = isRecord(value) ? value : {};
  return {
    response_latency_ms: num(src["response_latency_ms"]),
    paste_char_ratio: Math.min(1, Math.max(0, num(src["paste_char_ratio"]))),
    paste_event_count: num(src["paste_event_count"]),
    tab_blur_count: num(src["tab_blur_count"]),
  };
}

/** First plain-text line of an answer, capped; always a verbatim substring. */
function leadingQuote(answer: string): string {
  const beforeCode = answer.split("```")[0] ?? "";
  const line = (beforeCode.trim() || answer.trim()).split("\n")[0] ?? "";
  return line.slice(0, 140).trim();
}

function integrityFromTelemetry(turns: TranscriptTurn[]): IntegrityTier {
  const snaps = turns.flatMap((t) => (t.telemetry ? [t.telemetry] : []));
  if (snaps.length === 0) return "CLEAN";
  const avgPaste = snaps.reduce((sum, s) => sum + s.paste_char_ratio, 0) / snaps.length;
  const blurs = snaps.reduce((sum, s) => sum + s.tab_blur_count, 0);
  if (avgPaste > 0.9 && blurs >= 10) return "FLAGGED_HIGH";
  if (avgPaste > 0.5 || blurs >= 6) return "REVIEW";
  return "CLEAN";
}

/**
 * Demo grader. It cannot judge free text, so a dimension earns its fixture score only
 * when the answer contains the fixture's evidence line verbatim (i.e. the sample answer
 * was used). Otherwise the dimension is Unverified and cites the answer's own first line.
 */
export function gradeSession(session: MockSession): ScorecardReportResponse {
  const fixture = CANDIDATE_FIXTURES[session.candidate_handle] ?? STRONG_BACKEND_FIXTURE;
  const answered = session.turns.filter((t) => t.answer_text !== null);
  const lastAnswered = answered.at(-1);

  const dimensions = fixture.dimensions.map((d): DimensionScoreEvidence => {
    const turn = answered.find((t) => t.turn_index === d.turn_index);
    if (turn?.answer_text?.includes(d.cited_evidence_quote)) return d;
    const source = turn ?? lastAnswered;
    return {
      dimension: d.dimension,
      score: 0,
      turn_index: source?.turn_index ?? d.turn_index,
      cited_evidence_quote: leadingQuote(source?.answer_text ?? ""),
      technical_justification:
        "Demo grader: this answer was not one of the sample answers, so no mechanism could be verified. In demo mode only the built-in sample answers are scored above Unverified.",
    };
  });

  const total = dimensions.reduce((sum, d) => sum + d.score, 0);
  const verified = dimensions.some((d) => d.score >= 2);

  return {
    session_id: session.session_id,
    candidate_handle: session.candidate_handle,
    track: session.track,
    canonical_total: total,
    max_total: 12,
    integrity_tier: integrityFromTelemetry(answered),
    dimensions,
    verified_skill_tags: verified ? fixture.verified_skill_tags : [],
    transcript: answered,
    coach_plan: fixture.coach_plan,
  };
}

function fixtureReport(handle: string): ScorecardReportResponse | null {
  const f = CANDIDATE_FIXTURES[handle];
  if (!f) return null;
  return {
    session_id: `fixture_${handle}`,
    candidate_handle: f.candidate_handle,
    track: f.track,
    canonical_total: f.canonical_total,
    max_total: 12,
    integrity_tier: f.integrity_tier,
    dimensions: f.dimensions,
    verified_skill_tags: f.verified_skill_tags,
    transcript: f.turns,
    coach_plan: f.coach_plan,
  };
}

function resumeStage(uploadedAt: number): ResumeProcessingStage {
  const elapsed = Date.now() - uploadedAt;
  if (elapsed < 1200) return "EXTRACTING_TEXT";
  if (elapsed < 2600) return "SCRUBBING_PII";
  if (elapsed < 3800) return "VECTORIZING_CLAIMS";
  return "READY";
}

function entryFor(vacancyId: string, handle: string): ShortlistEntry {
  return (
    getDb().shortlist[shortlistKey(vacancyId, handle)] ?? {
      status: "NONE",
      reveal_requested: false,
    }
  );
}

function invitesForCandidate(handle: string): CandidateInvite[] {
  const fixture = CANDIDATE_FIXTURES[handle];
  return VACANCY_FIXTURES.flatMap((v): CandidateInvite[] => {
    const entry = entryFor(v.vacancy_id, handle);
    if (entry.status === "NONE") return [];
    return [
      {
        invite_id: `inv_${v.vacancy_id}`,
        vacancy_id: v.vacancy_id,
        company_name: v.company_name,
        vacancy_title: v.title,
        match_percent: fixture?.match_percent[v.vacancy_id] ?? 0,
        shortlist_status: entry.status,
        jd_prep_unlocked: entry.status === "INVITED" || entry.status === "REVEALED",
        reveal_requested: entry.reveal_requested,
      },
    ];
  });
}

function rankedRows(vacancyId: string): RankedCandidateRow[] {
  return Object.values(CANDIDATE_FIXTURES)
    .sort((a, b) => b.canonical_total - a.canonical_total)
    .map((f, i): RankedCandidateRow => {
      const entry = entryFor(vacancyId, f.candidate_handle);
      const scores: Record<RubricDimension, RubricScore> = {
        FUNDAMENTALS: 0,
        PROBLEM_SOLVING: 0,
        SYSTEM_TRADEOFFS: 0,
        LOGIC_CLARITY: 0,
      };
      for (const d of f.dimensions) scores[d.dimension] = d.score;
      return {
        rank: i + 1,
        candidate_handle: f.candidate_handle,
        track: f.track,
        canonical_total: f.canonical_total,
        max_total: 12,
        integrity_tier: f.integrity_tier,
        match_percent: f.match_percent[vacancyId] ?? 0,
        dimension_scores: scores,
        verified_skill_tags: f.verified_skill_tags,
        shortlist_status: entry.status,
        reveal_requested: entry.reveal_requested,
        // Blind by default: contact details leave the server only after mutual reveal.
        revealed_contact: entry.status === "REVEALED" ? f.contact : null,
      };
    });
}

function sseResponse(session: MockSession, signal: AbortSignal | null): Response {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let stall = false;
  try {
    stall = localStorage.getItem(SSE_FLAG_KEY) === "stall";
  } catch {
    stall = false;
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let last: AssessmentStatus | null = null;
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      const tick = () => {
        if (closed) return;
        const status = statusOf(session);
        if (status !== last && !(stall && last !== null)) {
          last = status;
          const evt: AssessmentSSEEvent = {
            type: "status",
            session_id: session.session_id,
            status,
            emitted_at: new Date().toISOString(),
          };
          controller.enqueue(encoder.encode(`event: status\ndata: ${JSON.stringify(evt)}\n\n`));
        }
        if (status === "COMPLETED" && !stall) close();
      };
      tick();
      timer = setInterval(tick, 400);
      signal?.addEventListener("abort", close);
    },
    cancel() {
      clearInterval(timer);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

interface Ctx {
  params: string[];
  body: unknown;
  query: URLSearchParams;
  role: UserRole;
  signal: AbortSignal | null;
}

type Handler = (ctx: Ctx) => Response;

interface Route {
  method: string;
  pattern: RegExp;
  /** Roles allowed; "PUBLIC" skips the bearer check. */
  access: "PUBLIC" | "ANY" | UserRole;
  handler: Handler;
}

function sessionOr404(id: string | undefined): MockSession | Response {
  const session = id ? getDb().sessions[id] : undefined;
  return session ?? fail(404, "SESSION_NOT_FOUND", "This assessment session does not exist.");
}

const routes: Route[] = [
  /* ---- auth ---- */
  {
    method: "POST",
    pattern: /^\/api\/v1\/auth\/(login|register)$/,
    access: "PUBLIC",
    handler: ({ params, body }) => {
      const src = isRecord(body) ? body : {};
      const role = asRole(src["role"]);
      const email = src["email"];
      const password = src["password"];
      if (!role || typeof email !== "string" || typeof password !== "string") {
        return fail(422, "VALIDATION_ERROR", "Email, password and role are required.");
      }
      if (params[0] === "register" && src["privacy_consent_90d_deletion"] !== true) {
        return fail(422, "CONSENT_REQUIRED", "Consent to the 90-day deletion policy is required.");
      }
      return json(200, issueTokens(role));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/auth\/refresh$/,
    access: "PUBLIC",
    handler: ({ body }) => {
      const token = isRecord(body) ? body["refresh_token"] : null;
      const match =
        typeof token === "string" ? /^mock-refresh\.(CANDIDATE|RECRUITER)\./.exec(token) : null;
      const role = match ? asRole(match[1]) : null;
      return role ? json(200, issueTokens(role)) : fail(401, "INVALID_REFRESH", "Session expired.");
    },
  },

  /* ---- resume & blind profile ---- */
  {
    method: "POST",
    pattern: /^\/api\/v1\/resumes$/,
    access: "CANDIDATE",
    handler: () => {
      const d = getDb();
      const uploadId = `upl_${Date.now().toString(36)}`;
      d.uploads[uploadId] = Date.now();
      saveDb();
      const res: ResumeUploadResponse = { upload_id: uploadId, stage: "EXTRACTING_TEXT" };
      return json(201, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/resumes\/([^/]+)\/status$/,
    access: "CANDIDATE",
    handler: ({ params }) => {
      const d = getDb();
      const id = params[0] ?? "";
      const uploadedAt = d.uploads[id];
      if (uploadedAt === undefined) return fail(404, "UPLOAD_NOT_FOUND", "Upload not found.");
      const stage = resumeStage(uploadedAt);
      if (stage === "READY" && (!d.profile || d.profile.uploaded_at !== uploadedAt)) {
        d.profile = { primary_track: d.profile?.primary_track ?? null, uploaded_at: uploadedAt };
        saveDb();
      }
      const res: ResumeStatusResponse = { upload_id: id, stage };
      return json(200, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/profile\/blind$/,
    access: "CANDIDATE",
    handler: () => {
      const d = getDb();
      if (!d.profile) return fail(404, "PROFILE_NOT_FOUND", "No resume has been processed yet.");
      const statuses = invitesForCandidate(STRONG_HANDLE).map((i) => i.shortlist_status);
      const res: BlindProfileResponse = {
        ...STRONG_BACKEND_FIXTURE.profile,
        primary_track: d.profile.primary_track,
        raw_pdf_expires_at: new Date(d.profile.uploaded_at + NINETY_DAYS_MS).toISOString(),
        shortlist_status: statuses.includes("REVEALED")
          ? "REVEALED"
          : statuses.includes("INVITED")
            ? "INVITED"
            : statuses.includes("SHORTLISTED")
              ? "SHORTLISTED"
              : "NONE",
      };
      return json(200, res);
    },
  },

  /* ---- assessment ---- */
  {
    method: "POST",
    pattern: /^\/api\/v1\/assessments\/start$/,
    access: "CANDIDATE",
    handler: ({ body }) => {
      const d = getDb();
      if (!d.profile) return fail(409, "PROFILE_REQUIRED", "Upload a resume before starting.");
      const requested = isRecord(body) ? body["primary_track"] : null;
      const track = TRACKS.find((t) => t === requested);
      if (!track) return fail(422, "VALIDATION_ERROR", "Choose a primary track.");
      if (track !== "BACKEND") {
        return fail(
          422,
          "TRACK_UNAVAILABLE",
          "Only the Backend question bank is loaded in demo mode.",
        );
      }
      const first = questionTurn(1);
      if (!first) return fail(500, "QUESTION_BANK_EMPTY", "No questions available.");
      const session: MockSession = {
        session_id: `sess_${Date.now().toString(36)}`,
        candidate_handle: STRONG_HANDLE,
        track,
        turns: [first],
        completed: false,
        grading_started_at: null,
      };
      d.sessions[session.session_id] = session;
      d.latest_session_id = session.session_id;
      d.profile.primary_track = track;
      saveDb();
      return json(201, toState(session));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/latest$/,
    access: "CANDIDATE",
    handler: () => {
      const d = getDb();
      const session = d.latest_session_id ? d.sessions[d.latest_session_id] : undefined;
      const res: LatestAssessmentResponse = { session: session ? toState(session) : null };
      return json(200, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/([^/]+)$/,
    access: "CANDIDATE",
    handler: ({ params }) => {
      const session = sessionOr404(params[0]);
      return session instanceof Response ? session : json(200, toState(session));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/turns$/,
    access: "CANDIDATE",
    handler: ({ params, body }) => {
      const session = sessionOr404(params[0]);
      if (session instanceof Response) return session;
      if (session.completed)
        return fail(409, "ASSESSMENT_CLOSED", "This assessment is already submitted.");
      const src = isRecord(body) ? body : {};
      const turn = session.turns.find((t) => t.answer_text === null);
      if (!turn || src["turn_index"] !== turn.turn_index) {
        return fail(409, "TURN_MISMATCH", "That turn is no longer open. Reload to continue.");
      }
      const answer = typeof src["answer_text"] === "string" ? src["answer_text"].trim() : "";
      if (answer.length < MIN_ANSWER_CHARS) {
        return fail(422, "ANSWER_TOO_SHORT", `Write at least ${MIN_ANSWER_CHARS} characters.`);
      }
      const wantsFinish = src["finish"] === true;
      if (wantsFinish && turn.turn_index < MIN_TURNS) {
        return fail(422, "TOO_EARLY_TO_FINISH", `You can finish from turn ${MIN_TURNS} onward.`);
      }
      turn.answer_text = answer;
      turn.answered_at = new Date().toISOString();
      turn.telemetry = parseTelemetry(src["telemetry"]);
      delete getDb().drafts[`${session.session_id}:${turn.turn_index}`];

      // Adaptive stop: the candidate finishes, or the engine has no further probe.
      const next = wantsFinish ? null : questionTurn(turn.turn_index + 1);
      if (next) {
        session.turns.push(next);
      } else {
        session.completed = true;
        session.grading_started_at = Date.now();
      }
      saveDb();
      const res: SubmitTurnResponse = {
        session: toState(session),
        assessment_complete: session.completed,
      };
      return json(200, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/draft$/,
    access: "CANDIDATE",
    handler: ({ params, query }) => {
      const key = `${params[0] ?? ""}:${query.get("turn_index") ?? ""}`;
      const res: DraftResponse = { draft: getDb().drafts[key] ?? null };
      return json(200, res);
    },
  },
  {
    method: "PUT",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/draft$/,
    access: "CANDIDATE",
    handler: ({ params, body }) => {
      const src = isRecord(body) ? body : {};
      const turnIndex = src["turn_index"];
      const text = src["text"];
      const updatedAt = src["updated_at"];
      if (
        typeof turnIndex !== "number" ||
        typeof text !== "string" ||
        typeof updatedAt !== "string"
      ) {
        return fail(422, "VALIDATION_ERROR", "Invalid draft payload.");
      }
      const d = getDb();
      const key = `${params[0] ?? ""}:${turnIndex}`;
      const existing = d.drafts[key];
      // Last write wins by client timestamp.
      if (!existing || Date.parse(updatedAt) >= Date.parse(existing.updated_at)) {
        d.drafts[key] = { turn_index: turnIndex, text, updated_at: updatedAt };
        saveDb();
      }
      const res: DraftResponse = { draft: d.drafts[key] ?? null };
      return json(200, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/status$/,
    access: "CANDIDATE",
    handler: ({ params }) => {
      const session = sessionOr404(params[0]);
      if (session instanceof Response) return session;
      const res: AssessmentStatusResponse = {
        session_id: session.session_id,
        status: statusOf(session),
        updated_at: new Date().toISOString(),
      };
      return json(200, res);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/events$/,
    access: "CANDIDATE",
    handler: ({ params, signal }) => {
      const session = sessionOr404(params[0]);
      return session instanceof Response ? session : sseResponse(session, signal);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/assessments\/([^/]+)\/report$/,
    access: "CANDIDATE",
    handler: ({ params }) => {
      const session = sessionOr404(params[0]);
      if (session instanceof Response) return session;
      if (statusOf(session) !== "COMPLETED") {
        return fail(409, "REPORT_NOT_READY", "Your report is still being prepared.");
      }
      return json(200, gradeSession(session));
    },
  },

  /* ---- invites, reveal, JD prep (candidate) ---- */
  {
    method: "GET",
    pattern: /^\/api\/v1\/invites$/,
    access: "CANDIDATE",
    handler: () => json(200, invitesForCandidate(STRONG_HANDLE)),
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/invites\/inv_([^/]+)\/reveal-consent$/,
    access: "CANDIDATE",
    handler: ({ params, body }) => {
      const vacancyId = params[0] ?? "";
      const key = shortlistKey(vacancyId, STRONG_HANDLE);
      const entry = getDb().shortlist[key];
      if (!entry || entry.status === "NONE")
        return fail(404, "INVITE_NOT_FOUND", "Invite not found.");
      if (!entry.reveal_requested || entry.status === "SHORTLISTED") {
        return fail(
          409,
          "REVEAL_NOT_REQUESTED",
          "The recruiter has not asked to reveal contact details.",
        );
      }
      if (!isRecord(body) || body["consent"] !== true) {
        return fail(422, "CONSENT_REQUIRED", "Explicit consent is required.");
      }
      entry.status = "REVEALED";
      saveDb();
      const invite = invitesForCandidate(STRONG_HANDLE).find((i) => i.vacancy_id === vacancyId);
      return json(200, invite);
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/vacancies\/([^/]+)\/prep$/,
    access: "CANDIDATE",
    handler: ({ params }) => {
      const vacancyId = params[0] ?? "";
      const vacancy = VACANCY_FIXTURES.find((v) => v.vacancy_id === vacancyId);
      const prep = JD_PREP_FIXTURES[vacancyId];
      if (!vacancy || !prep) return fail(404, "VACANCY_NOT_FOUND", "Vacancy not found.");
      const status = entryFor(vacancyId, STRONG_HANDLE).status;
      if (status !== "INVITED" && status !== "REVEALED") {
        return fail(403, "PREP_LOCKED", "JD prep unlocks once the company invites you.");
      }
      const res: JdMockPrepResponse = { vacancy, ...prep };
      return json(200, res);
    },
  },

  /* ---- recruiter ---- */
  {
    method: "GET",
    pattern: /^\/api\/v1\/vacancies$/,
    access: "RECRUITER",
    handler: () => json(200, VACANCY_FIXTURES),
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/vacancies\/([^/]+)\/candidates$/,
    access: "RECRUITER",
    handler: ({ params }) => json(200, rankedRows(params[0] ?? "")),
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/vacancies\/([^/]+)\/candidates\/([^/]+)\/shortlist$/,
    access: "RECRUITER",
    handler: ({ params, body }) => {
      const [vacancyId = "", handle = ""] = params;
      const status = isRecord(body) ? body["status"] : null;
      if (status !== "SHORTLISTED" && status !== "INVITED") {
        return fail(422, "VALIDATION_ERROR", "Status must be SHORTLISTED or INVITED.");
      }
      const current = entryFor(vacancyId, handle);
      if (current.status === "REVEALED") return fail(409, "ALREADY_REVEALED", "Already revealed.");
      getDb().shortlist[shortlistKey(vacancyId, handle)] = { ...current, status };
      saveDb();
      return json(200, rankedRows(vacancyId));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/v1\/vacancies\/([^/]+)\/candidates\/([^/]+)\/reveal-request$/,
    access: "RECRUITER",
    handler: ({ params }) => {
      const [vacancyId = "", handle = ""] = params;
      const current = entryFor(vacancyId, handle);
      if (current.status !== "INVITED") {
        return fail(409, "INVITE_REQUIRED", "Invite the candidate before requesting a reveal.");
      }
      getDb().shortlist[shortlistKey(vacancyId, handle)] = { ...current, reveal_requested: true };
      saveDb();
      return json(200, rankedRows(vacancyId));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/v1\/candidates\/([^/]+)\/report$/,
    access: "RECRUITER",
    handler: ({ params }) => {
      const report = fixtureReport(params[0] ?? "");
      return report ? json(200, report) : fail(404, "CANDIDATE_NOT_FOUND", "Candidate not found.");
    },
  },
];

/* ------------------------------------------------------------------ */
/* Transport                                                           */
/* ------------------------------------------------------------------ */

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function parseBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") return body ?? null;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

export async function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new TypeError("Failed to fetch"); // behave like a real offline fetch
  }
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(href, "http://mock.local");
  const method = (init?.method ?? "GET").toUpperCase();
  const signal = init?.signal ?? null;

  await delay(120 + Math.random() * 160);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  for (const route of routes) {
    if (route.method !== method) continue;
    const match = route.pattern.exec(url.pathname);
    if (!match) continue;

    let role: UserRole = "CANDIDATE";
    if (route.access !== "PUBLIC") {
      const fromHeader = roleFromAuthHeader(new Headers(init?.headers));
      if (!fromHeader) return fail(401, "UNAUTHENTICATED", "Missing or invalid bearer token.");
      if (route.access !== "ANY" && route.access !== fromHeader) {
        return fail(403, "FORBIDDEN", "Your role cannot access this resource.");
      }
      role = fromHeader;
    }
    return route.handler({
      params: match.slice(1),
      body: parseBody(init?.body),
      query: url.searchParams,
      role,
      signal,
    });
  }
  return fail(404, "NOT_FOUND", `No mock handler for ${method} ${url.pathname}`);
}
