/**
 * API contracts for Unseen Talent (`/api/v1/*`).
 * Shared by the real backend client and the in-browser mock transport.
 */

export type UserRole = "CANDIDATE" | "RECRUITER";
export type RoleTrack = "BACKEND" | "FRONTEND" | "DATA" | "QA" | "DEVOPS";
export type RubricDimension =
  "FUNDAMENTALS" | "PROBLEM_SOLVING" | "SYSTEM_TRADEOFFS" | "LOGIC_CLARITY";
export type AssessmentStatus =
  "IN_PROGRESS" | "GRADING_QUEUED" | "SCORING_RUBRIC" | "GENERATING_COACH_PLAN" | "COMPLETED";
export type IntegrityTier = "CLEAN" | "REVIEW" | "FLAGGED_HIGH";
export type ShortlistStatus = "NONE" | "SHORTLISTED" | "INVITED" | "REVEALED";

/** 0 = Unverified, 1 = Surface, 2 = Applied, 3 = Production-Ready */
export type RubricScore = 0 | 1 | 2 | 3;
export type TurnKind = "WARMUP" | "DEEP_DEBUG" | "TRADEOFF" | "CONSISTENCY_CHECK";
export type ResumeProcessingStage =
  "EXTRACTING_TEXT" | "SCRUBBING_PII" | "VECTORIZING_CLAIMS" | "READY";
export type ClaimCategory = "EDUCATION" | "EXPERIENCE" | "PROJECT" | "CONTACT";

/* ---------- Errors ---------- */

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/* ---------- Auth ---------- */

export interface AuthUser {
  id: string;
  role: UserRole;
  /** Opaque handle for candidates; null for recruiters. */
  candidate_handle: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
  role: UserRole;
}

export interface RegisterRequest extends LoginRequest {
  /** Explicit consent to the 90-day raw-PDF auto-deletion policy. */
  privacy_consent_90d_deletion: true;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

export interface RefreshRequest {
  refresh_token: string;
}

/* ---------- Resume & blind profile ---------- */

export interface ResumeUploadResponse {
  upload_id: string;
  stage: ResumeProcessingStage;
}

export interface ResumeStatusResponse {
  upload_id: string;
  stage: ResumeProcessingStage;
}

export interface ScrubbedClaim {
  id: string;
  category: ClaimCategory;
  /** Scrubbed text; redactions appear as tokens such as `[INSTITUTION_REDACTED]`. */
  text: string;
}

export interface BlindProfileResponse {
  candidate_handle: string;
  primary_track: RoleTrack | null;
  scrubbed_claims: ScrubbedClaim[];
  redaction_summary: {
    pii_fields_removed: number;
    institutions_redacted: number;
  };
  /** ISO timestamp when the raw PDF is auto-deleted (90-day TTL). */
  raw_pdf_expires_at: string;
  shortlist_status: ShortlistStatus;
}

/* ---------- Assessment ---------- */

export interface TurnTelemetrySnapshot {
  response_latency_ms: number;
  /** Pasted characters divided by final answer length, 0..1. */
  paste_char_ratio: number;
  paste_event_count: number;
  tab_blur_count: number;
}

export interface TranscriptTurn {
  turn_index: number;
  kind: TurnKind;
  /** Markdown subset: paragraphs, inline code and fenced code blocks. */
  question_markdown: string;
  answer_text: string | null;
  answered_at: string | null;
  telemetry: TurnTelemetrySnapshot | null;
}

export interface AssessmentSessionState {
  session_id: string;
  candidate_handle: string;
  track: RoleTrack;
  status: AssessmentStatus;
  /** 1-based index of the turn awaiting an answer. */
  current_turn: number;
  min_turns: number;
  max_turns: number;
  /** True once the candidate may end the assessment explicitly. */
  can_finish: boolean;
  turns: TranscriptTurn[];
}

export interface StartAssessmentRequest {
  primary_track: RoleTrack;
}

export interface LatestAssessmentResponse {
  session: AssessmentSessionState | null;
}

export interface SubmitTurnRequest {
  turn_index: number;
  answer_text: string;
  telemetry: TurnTelemetrySnapshot;
  /** Candidate explicitly ends the assessment with this answer. */
  finish: boolean;
}

export interface SubmitTurnResponse {
  session: AssessmentSessionState;
  assessment_complete: boolean;
}

export interface DraftPayload {
  turn_index: number;
  text: string;
  /** ISO timestamp of the last local edit. */
  updated_at: string;
}

export interface DraftResponse {
  draft: DraftPayload | null;
}

export interface AssessmentStatusResponse {
  session_id: string;
  status: AssessmentStatus;
  updated_at: string;
}

export interface AssessmentSSEEvent {
  type: "status";
  session_id: string;
  status: AssessmentStatus;
  emitted_at: string;
}

/* ---------- Scorecard & coaching ---------- */

export interface DimensionScoreEvidence {
  dimension: RubricDimension;
  score: RubricScore;
  /** Turn in which the evidence occurred. */
  turn_index: number;
  /** Verbatim substring of that turn's answer. */
  cited_evidence_quote: string;
  technical_justification: string;
}

export interface CoachTask {
  id: string;
  day: number;
  title: string;
  detail: string;
  estimated_hours: number;
  dimension: RubricDimension;
}

export interface FollowUpDrill {
  id: string;
  title: string;
  prompt_markdown: string;
  targets: RubricDimension;
}

export interface CoachPlan {
  rejection_risk_if_unfixed: string[];
  seven_day_tasks: CoachTask[];
  follow_up_drills: FollowUpDrill[];
}

export interface ScorecardReportResponse {
  session_id: string;
  candidate_handle: string;
  track: RoleTrack;
  canonical_total: number;
  max_total: number;
  integrity_tier: IntegrityTier;
  dimensions: DimensionScoreEvidence[];
  verified_skill_tags: string[];
  transcript: TranscriptTurn[];
  coach_plan: CoachPlan;
}

/* ---------- Vacancies, shortlist, invites, reveal ---------- */

export interface CreateVacancyRequest {
  title: string;
  track: RoleTrack;
  jd_text: string;
  must_have_skills: string[];
  min_canonical_total: number;
}

export interface Vacancy {
  vacancy_id: string;
  company_name: string;
  title: string;
  track: RoleTrack;
  jd_summary: string;
  must_have_skills: string[];
  min_canonical_total: number;
}

export interface RevealedContactInfo {
  full_name: string;
  email: string;
  phone: string;
  location: string;
}

export interface RankedCandidateRow {
  rank: number;
  candidate_handle: string;
  track: RoleTrack;
  canonical_total: number;
  max_total: number;
  integrity_tier: IntegrityTier;
  match_percent: number;
  dimension_scores: Record<RubricDimension, RubricScore>;
  verified_skill_tags: string[];
  shortlist_status: ShortlistStatus;
  reveal_requested: boolean;
  /** Only present once `shortlist_status === "REVEALED"`. */
  revealed_contact: RevealedContactInfo | null;
}

export interface UpdateShortlistRequest {
  status: Extract<ShortlistStatus, "SHORTLISTED" | "INVITED">;
}

export interface CandidateInvite {
  invite_id: string;
  vacancy_id: string;
  company_name: string;
  vacancy_title: string;
  match_percent: number;
  shortlist_status: ShortlistStatus;
  jd_prep_unlocked: boolean;
  /** Recruiter has asked for mutual contact reveal. */
  reveal_requested: boolean;
}

export interface RevealConsentRequest {
  consent: true;
}

export interface JdPrepQuestion {
  id: string;
  prompt_markdown: string;
  jd_requirement: string;
  strong_answer_covers: string[];
}

export interface JdMockPrepResponse {
  vacancy: Vacancy;
  focus_areas: string[];
  questions: JdPrepQuestion[];
}
