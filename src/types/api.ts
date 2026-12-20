/**
 * Live API contracts for Unseen Talent (`/api/v1/*`).
 * Shared across the Go Core gateway, Python FastAPI service, and optional mock transport.
 */

export type UserRole = "CANDIDATE" | "RECRUITER" | "ADMIN";
export type RoleTrack = "BACKEND" | "FRONTEND" | "DATA" | "QA" | "DEVOPS";

export type RubricDimension =
  "fundamentals" | "problem_solving_debugging" | "system_tradeoffs" | "logic_clarity";

export type AssessmentStatus =
  "IN_PROGRESS" | "GRADING_QUEUED" | "COMPLETED" | "FAILED" | "EXPIRED";

export type GradingStage =
  | "GRADING_QUEUED"
  | "SCORING_RUBRIC"
  | "VERIFYING_EVIDENCE"
  | "GENERATING_COACH_PLAN"
  | "COMPLETED"
  | "FAILED";

export type IntegrityTier = "CLEAN" | "REVIEW" | "FLAGGED_HIGH";

export type ShortlistStatus =
  "RANKED" | "SHORTLISTED" | "CANDIDATE_ACCEPTED" | "REVEALED" | "REJECTED";

/** 0 = Unverified, 1 = Surface, 2 = Applied, 3 = Production-Ready */
export type RubricScore = 0 | 1 | 2 | 3;

/* ---------- Auth (/api/v1/auth/* -> Go Core) ---------- */

export interface AuthSession {
  access_token: string;
  user_id: string;
  role: UserRole;
  public_handle?: string | undefined;
  company_id?: string | undefined;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  role: "CANDIDATE" | "RECRUITER";
  full_name?: string | undefined;
  phone?: string | undefined;
  company_name?: string | undefined;
  consent_90d_ttl: boolean;
}

/* ---------- Blind Resume Profile (/api/v1/resumes/* -> FastAPI) ---------- */

export interface BlindProjectClaim {
  project_label: string;
  architecture_summary: string;
  claimed_technologies: string[];
  complexity_signals: string[];
}

export interface BlindProfileResponse {
  candidate_id: string;
  public_handle: string;
  primary_track: RoleTrack;
  extracted_skills: string[];
  blinded_claims_json: {
    experience_band: "FRESHER" | "0_1_YEARS" | "1_3_YEARS" | string;
    projects: BlindProjectClaim[];
    redacted_entity_count: number;
  };
  scrubber_version: string;
  updated_at: string;
}

/* ---------- Live Adaptive Interview (/api/v1/assessments/* -> FastAPI) ---------- */

export interface TranscriptTurn {
  turn_index: number;
  target_dimension: RubricDimension;
  difficulty_level: 1 | 2 | 3;
  question_text: string;
  answer_text: string | null;
  response_latency_ms?: number | undefined;
  created_at: string;
}

export interface AssessmentSessionState {
  session_id: string;
  public_handle: string;
  role_track: RoleTrack;
  status: AssessmentStatus;
  current_turn: number;
  min_turns: number;
  max_turns: number;
  turns: TranscriptTurn[];
  draft_answer?: string | undefined;
  draft_updated_at?: string | undefined;
}

export interface StartAssessmentRequest {
  role_track: RoleTrack;
}

export interface SaveDraftRequest {
  turn_index: number;
  draft_text: string;
  client_updated_at: string;
}

export interface SaveDraftResponse {
  session_id: string;
  turn_index: number;
  draft_updated_at: string;
}

export interface SubmitTurnRequest {
  turn_index: number;
  answer_text: string;
  response_latency_ms: number;
  paste_char_ratio: number;
  paste_event_count: number;
  tab_blur_count: number;
}

export type SubmitTurnResponse =
  | {
      status: "IN_PROGRESS";
      next_turn: TranscriptTurn;
    }
  | {
      status: "GRADING_QUEUED";
      sse_url?: string | undefined;
    };

export interface AssessmentSSEEvent {
  stage: GradingStage;
  message: string;
  scorecard_id?: string | null | undefined;
}

/* ---------- Scorecard & Coaching Report ---------- */

export interface DimensionEvaluation {
  dimension: RubricDimension;
  score: RubricScore;
  cited_turn_index: number;
  cited_evidence_quote: string;
  technical_justification: string;
}

export interface GapLearningStep {
  target_dimension: RubricDimension;
  observed_gap: string;
  rejection_risk_if_unfixed: string;
  concrete_practice_task: string;
  estimated_hours: number;
}

export interface ScorecardReportResponse {
  scorecard_id: string;
  session_id: string;
  public_handle: string;
  role_track: RoleTrack;
  canonical_total: number;
  evaluations: DimensionEvaluation[];
  verified_skills: { skill_tag: string; verified_level: number }[];
  key_strengths: string[];
  coaching_plan: {
    summary_encouragement: string;
    priority_gaps: GapLearningStep[];
    mock_drill_questions: string[];
  };
  grader_adapter_version?: string | undefined;
  created_at: string;
  turns?: TranscriptTurn[] | undefined;
}

/* ---------- Recruiter Vacancies & Rankings (/api/v1/vacancies/* -> Go Core) ---------- */

export type RubricWeightsMap = Record<RubricDimension, number>;

export interface CreateVacancyRequest {
  title: string;
  role_track: RoleTrack;
  must_have_skills: string[];
  nice_to_have_skills: string[];
  min_verified_total: number;
  rubric_weights_json: RubricWeightsMap;
  alpha_rubric_weight: number;
  blind_jd_summary: string;
}

export interface VacancyRecord extends CreateVacancyRequest {
  id: string;
  vacancy_id?: string | undefined;
  company_name?: string | undefined;
  created_at: string;
  shortlisted_count?: number | undefined;
  eligible_pool_count?: number | undefined;
}

export interface VacanciesListResponse {
  vacancies: VacancyRecord[] | null;
}

export interface RevealedContactInfo {
  full_name: string;
  email: string;
  phone?: string | undefined;
  revealed_at?: string | undefined;
}

export interface RankedCandidateRow {
  candidate_id: string;
  public_handle: string;
  scorecard_id?: string | undefined;
  final_match_score: number;
  weighted_rubric_norm: number;
  vector_similarity: number;
  canonical_total: number;
  dimension_scores: Record<RubricDimension, RubricScore>;
  verified_must_haves: string[];
  integrity_tier: IntegrityTier;
  shortlist_status: ShortlistStatus;
  jd_prep_unlocked?: boolean | undefined;
  revealed_contact?: RevealedContactInfo | undefined;
}

export interface CandidateEvidenceBundle {
  candidate: RankedCandidateRow;
  scorecard: ScorecardReportResponse;
  transcript: TranscriptTurn[];
  blind_profile: BlindProfileResponse;
}

export interface ShortlistCandidateRequest {
  unlock_jd_prep: boolean;
  recruiter_note?: string | undefined;
}

/* ---------- Candidate Invites, Mutual PII Reveal & JD Prep ---------- */

export interface CandidateInviteItem {
  invite_id: string;
  vacancy_id: string;
  company_name: string;
  vacancy_title: string;
  role_track: RoleTrack;
  final_match_score: number;
  shortlist_status: ShortlistStatus;
  jd_prep_unlocked: boolean;
  blind_jd_summary: string;
  invited_at: string;
  revealed_at?: string | undefined;
  revealed_fields?: string[] | undefined;
  audit_log_id?: string | undefined;
}

export interface ConsentRevealRequest {
  invite_id: string;
  vacancy_id: string;
  consent_confirmed: true;
  disclosed_fields: ("full_name" | "email" | "phone")[];
}

export interface ConsentRevealResponse {
  invite_id: string;
  vacancy_id: string;
  shortlist_status: "REVEALED";
  audit_log_id: string;
  revealed_at: string;
}

export interface JdMockPrepPrompt {
  prompt_id: string;
  target_dimension: RubricDimension;
  focus_skill: string;
  scenario_question: string;
  what_strong_answers_cover: string[];
}

export interface JdMockPrepPack {
  vacancy_id: string;
  company_name: string;
  vacancy_title: string;
  role_track: RoleTrack;
  blind_jd_summary: string;
  focus_skills: string[];
  prompts: JdMockPrepPrompt[];
}

export interface JdPrepAttemptFeedback {
  prompt_id: string;
  estimated_band: RubricScore;
  strengths_noted: string[];
  missing_mechanisms: string[];
  refined_hint: string;
}
