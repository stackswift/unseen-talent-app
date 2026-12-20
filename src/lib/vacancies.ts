import type { VacancyRecord } from "@/types/api";

/**
 * Returns true when `value` is a non-empty string that is not the literal
 * `"undefined"` or `"null"` (guards route params and API entity IDs).
 */
export function isValidId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== "undefined" && trimmed !== "null";
}

/**
 * Resolves an entity identifier preferring Go Core's `.id` field, with an
 * optional legacy fallback key (e.g. `"vacancy_id"`, `"invite_id"`, `"session_id"`).
 */
export function resolveEntityId(raw: Record<string, unknown>, fallbackKey?: string): string {
  const primary = raw["id"];
  if (isValidId(primary)) return primary.trim();
  if (fallbackKey) {
    const fallback = raw[fallbackKey];
    if (isValidId(fallback)) return fallback.trim();
  }
  return "";
}

/**
 * Normalizes a raw vacancy object from Go Core (`.id`) or mocks so both
 * `id` and `vacancy_id` are populated and skill slices are guaranteed arrays.
 */
export function normalizeVacancy(raw: unknown): VacancyRecord | null {
  if (typeof raw !== "object" || raw === null) return null;
  const rec = raw as Record<string, unknown>;
  const id = resolveEntityId(rec, "vacancy_id");
  if (!id) return null;

  return {
    ...(rec as unknown as VacancyRecord),
    id,
    vacancy_id: id,
    must_have_skills: Array.isArray(rec["must_have_skills"]) ? rec["must_have_skills"] : [],
    nice_to_have_skills: Array.isArray(rec["nice_to_have_skills"])
      ? rec["nice_to_have_skills"]
      : [],
  };
}

/**
 * Unwraps `GET /api/v1/vacancies` which returns `{ vacancies: [...] }`
 * (or `{ vacancies: null }`), falling back cleanly if given a bare array.
 */
export function unwrapVacanciesResponse(res: unknown): VacancyRecord[] {
  let list: unknown[] = [];
  if (Array.isArray(res)) {
    list = res;
  } else if (typeof res === "object" && res !== null && "vacancies" in res) {
    const inner = (res as { vacancies?: unknown }).vacancies;
    if (Array.isArray(inner)) list = inner;
  }
  return list.map(normalizeVacancy).filter((v): v is VacancyRecord => v !== null);
}

/**
 * Unwraps `POST /api/v1/vacancies` returning either `{ vacancy: { id, ... } }`
 * or `{ id, ... }`.
 */
export function unwrapCreatedVacancy(res: unknown): VacancyRecord | null {
  if (typeof res !== "object" || res === null) return null;
  if ("vacancy" in res) {
    const inner = (res as { vacancy?: unknown }).vacancy;
    const normalized = normalizeVacancy(inner);
    if (normalized) return normalized;
  }
  return normalizeVacancy(res);
}
