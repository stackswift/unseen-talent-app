/**
 * Optional in-browser mock transport for `VITE_ENABLE_MOCKS=true`.
 * Mirrors the live Go Core + FastAPI route paths.
 */
import {
  DEMO_BLIND_PROFILE,
  DEMO_CANDIDATE_ID,
  DEMO_HANDLE,
  DEMO_INVITES,
  DEMO_PREP_PACK,
  DEMO_RANKED_ROWS,
  DEMO_SCORECARD,
  DEMO_TRANSCRIPT,
  DEMO_VACANCY,
  createDemoSession,
} from "@/mocks/fixtures";
import type {
  AssessmentSessionState,
  AuthSession,
  CandidateEvidenceBundle,
  CandidateInviteItem,
  JdPrepAttemptFeedback,
  RankedCandidateRow,
  RoleTrack,
  SaveDraftResponse,
  SubmitTurnResponse,
  UserRole,
  VacancyRecord,
} from "@/types/api";

const sessions = new Map<string, AssessmentSessionState>();
const vacancies = new Map<string, VacancyRecord>([[DEMO_VACANCY.vacancy_id, DEMO_VACANCY]]);
const rankings = new Map<string, RankedCandidateRow[]>([
  [DEMO_VACANCY.vacancy_id, [...DEMO_RANKED_ROWS]],
]);
let invites: CandidateInviteItem[] = [...DEMO_INVITES];

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function parseBody(body: BodyInit | null | undefined): Record<string, unknown> {
  if (typeof body !== "string") return {};
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(href, "http://mock.local");
  const method = (init?.method ?? "GET").toUpperCase();
  const path = url.pathname;
  const body = parseBody(init?.body);

  if (method === "POST" && path === "/api/v1/auth/login") {
    const email = String(body["email"] ?? "");
    const isRecruiter = email.includes("recruiter") || email.includes("hire");
    const session: AuthSession = {
      access_token: `mock.${isRecruiter ? "recruiter" : "candidate"}.${Date.now()}`,
      user_id: isRecruiter ? "usr_recruiter_demo" : DEMO_CANDIDATE_ID,
      role: (isRecruiter ? "RECRUITER" : "CANDIDATE") as UserRole,
      ...(isRecruiter ? { company_id: "comp_demo" } : { public_handle: DEMO_HANDLE }),
    };
    return json(200, session);
  }

  if (method === "POST" && path === "/api/v1/auth/register") {
    const role = body["role"] === "RECRUITER" ? "RECRUITER" : "CANDIDATE";
    const session: AuthSession = {
      access_token: `mock.${role.toLowerCase()}.${Date.now()}`,
      user_id: role === "RECRUITER" ? "usr_recruiter_demo" : DEMO_CANDIDATE_ID,
      role,
      ...(role === "RECRUITER" ? { company_id: "comp_demo" } : { public_handle: DEMO_HANDLE }),
    };
    return json(201, session);
  }

  if (method === "GET" && path === "/api/v1/resumes/me") {
    return json(200, DEMO_BLIND_PROFILE);
  }

  if (method === "POST" && path === "/api/v1/resumes/upload") {
    return json(200, DEMO_BLIND_PROFILE);
  }

  if (method === "POST" && path === "/api/v1/assessments/start") {
    const id = `sess_${Date.now().toString(36)}`;
    const session = createDemoSession(id);
    session.role_track = (body["role_track"] as RoleTrack | undefined) ?? "BACKEND";
    sessions.set(id, session);
    return json(201, session);
  }

  const sessMatch = /^\/api\/v1\/assessments\/([^/]+)$/.exec(path);
  if (method === "GET" && sessMatch?.[1]) {
    const id = sessMatch[1];
    return json(200, sessions.get(id) ?? createDemoSession(id));
  }

  const draftMatch = /^\/api\/v1\/assessments\/([^/]+)\/draft$/.exec(path);
  if (method === "PUT" && draftMatch?.[1]) {
    const resp: SaveDraftResponse = {
      session_id: draftMatch[1],
      turn_index: Number(body["turn_index"] ?? 1),
      draft_updated_at: new Date().toISOString(),
    };
    return json(200, resp);
  }

  const turnMatch = /^\/api\/v1\/assessments\/([^/]+)\/turn$/.exec(path);
  if (method === "POST" && turnMatch?.[1]) {
    const id = turnMatch[1];
    const session = sessions.get(id) ?? createDemoSession(id);
    const turnIdx = Number(body["turn_index"] ?? 1);
    const answer = String(body["answer_text"] ?? "");
    const existing = session.turns.find((t) => t.turn_index === turnIdx);
    if (existing) existing.answer_text = answer;

    if (turnIdx >= DEMO_TRANSCRIPT.length) {
      session.status = "COMPLETED";
      const done: SubmitTurnResponse = { status: "GRADING_QUEUED" };
      return json(202, done);
    }

    const next = { ...DEMO_TRANSCRIPT[turnIdx]!, answer_text: null };
    session.turns.push(next);
    session.current_turn = next.turn_index;
    const resp: SubmitTurnResponse = { status: "IN_PROGRESS", next_turn: next };
    return json(200, resp);
  }

  const reportMatch = /^\/api\/v1\/assessments\/([^/]+)\/report$/.exec(path);
  if (method === "GET" && reportMatch?.[1]) {
    return json(200, { ...DEMO_SCORECARD, session_id: reportMatch[1] });
  }

  const eventsMatch = /^\/api\/v1\/assessments\/([^/]+)\/events$/.exec(path);
  if (method === "GET" && eventsMatch?.[1]) {
    const enc = new TextEncoder();
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const stages = ["GRADING_QUEUED", "SCORING_RUBRIC", "VERIFYING_EVIDENCE", "COMPLETED"];
        stages.forEach((stage, i) => {
          const timer = setTimeout(() => {
            if (cancelled) return;
            try {
              controller.enqueue(
                enc.encode(`data: ${JSON.stringify({ stage, message: `Stage: ${stage}` })}\n\n`),
              );
              if (i === stages.length - 1) controller.close();
            } catch {
              cancelled = true;
            }
          }, i * 600);
          timers.push(timer);
        });
      },
      cancel() {
        cancelled = true;
        timers.forEach(clearTimeout);
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
    });
  }

  if (method === "GET" && path === "/api/v1/vacancies") {
    return json(200, { vacancies: Array.from(vacancies.values()) });
  }

  if (method === "POST" && path === "/api/v1/vacancies") {
    const id = `vac_${Date.now().toString(36)}`;
    const record: VacancyRecord = {
      vacancy_id: id,
      company_name: "Demo Engineering",
      title: String(body["title"] ?? "Backend Engineer"),
      role_track: (body["role_track"] as RoleTrack | undefined) ?? "BACKEND",
      must_have_skills: (body["must_have_skills"] as string[] | undefined) ?? [],
      nice_to_have_skills: (body["nice_to_have_skills"] as string[] | undefined) ?? [],
      min_verified_total: Number(body["min_verified_total"] ?? 6),
      rubric_weights_json: (body[
        "rubric_weights_json"
      ] as VacancyRecord["rubric_weights_json"]) ?? {
        fundamentals: 0.25,
        problem_solving_debugging: 0.25,
        system_tradeoffs: 0.25,
        logic_clarity: 0.25,
      },
      alpha_rubric_weight: Number(body["alpha_rubric_weight"] ?? 0.65),
      blind_jd_summary: String(body["blind_jd_summary"] ?? ""),
      created_at: new Date().toISOString(),
      eligible_pool_count: DEMO_RANKED_ROWS.length,
      shortlisted_count: 0,
    };
    vacancies.set(id, record);
    rankings.set(id, [...DEMO_RANKED_ROWS]);
    return json(201, record);
  }

  const vacRankMatch = /^\/api\/v1\/vacancies\/([^/]+)\/rankings$/.exec(path);
  if (method === "GET" && vacRankMatch?.[1]) {
    const id = vacRankMatch[1];
    return json(200, {
      vacancy: vacancies.get(id) ?? DEMO_VACANCY,
      candidates: rankings.get(id) ?? DEMO_RANKED_ROWS,
    });
  }

  const evMatch = /^\/api\/v1\/vacancies\/([^/]+)\/candidates\/([^/]+)\/evidence$/.exec(path);
  if (method === "GET" && evMatch?.[1] && evMatch[2]) {
    const rows = rankings.get(evMatch[1]) ?? DEMO_RANKED_ROWS;
    const candidate = rows.find((r) => r.candidate_id === evMatch[2]) ?? DEMO_RANKED_ROWS[0]!;
    const bundle: CandidateEvidenceBundle = {
      candidate,
      scorecard: DEMO_SCORECARD,
      transcript: DEMO_TRANSCRIPT,
      blind_profile: DEMO_BLIND_PROFILE,
    };
    return json(200, bundle);
  }

  const slMatch = /^\/api\/v1\/vacancies\/([^/]+)\/shortlist\/([^/]+)$/.exec(path);
  if (method === "POST" && slMatch?.[1] && slMatch[2]) {
    const rows = rankings.get(slMatch[1]) ?? [...DEMO_RANKED_ROWS];
    const updated = rows.map((r) =>
      r.candidate_id === slMatch[2]
        ? { ...r, shortlist_status: "SHORTLISTED" as const, jd_prep_unlocked: true }
        : r,
    );
    rankings.set(slMatch[1], updated);
    return json(200, { ok: true });
  }

  if (method === "GET" && path === "/api/v1/reveals/invites") {
    return json(200, { invites });
  }

  const consentMatch = /^\/api\/v1\/reveals\/([^/]+)\/consent$/.exec(path);
  if (method === "POST" && consentMatch?.[1]) {
    const revealedAt = new Date().toISOString();
    invites = invites.map((i) =>
      i.invite_id === consentMatch[1]
        ? { ...i, shortlist_status: "REVEALED", revealed_at: revealedAt, audit_log_id: "aud_demo" }
        : i,
    );
    return json(200, {
      invite_id: consentMatch[1],
      vacancy_id: String(body["vacancy_id"] ?? DEMO_VACANCY.vacancy_id),
      shortlist_status: "REVEALED",
      audit_log_id: "aud_demo",
      revealed_at: revealedAt,
    });
  }

  if (method === "GET" && path.startsWith("/api/v1/prep/")) {
    return json(200, DEMO_PREP_PACK);
  }

  if (method === "POST" && path.includes("/attempt")) {
    const fb: JdPrepAttemptFeedback = {
      prompt_id: String(body["prompt_id"] ?? "p1"),
      estimated_band: 2,
      strengths_noted: ["Addresses concurrency primitives directly."],
      missing_mechanisms: ["State exact timeout vs DB lease invariants."],
      refined_hint: "Walk through what happens when the DB commits but the HTTP response drops.",
    };
    return json(200, fb);
  }

  return json(404, { error: `No mock handler for ${method} ${path}` });
}
