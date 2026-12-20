import { fetchEventSource } from "@microsoft/fetch-event-source";

import { api, apiUrl, getTransport } from "@/lib/apiClient";
import { useAuthStore } from "@/stores/authStore";
import type { AssessmentSSEEvent, AssessmentSessionState, GradingStage } from "@/types/api";

export const SSE_IDLE_TIMEOUT_MS = 6000;
export const STATUS_POLL_INTERVAL_MS = 4000;

export type EventsTransport = "SSE" | "POLLING";

export interface AssessmentEventHandlers {
  onEvent: (event: AssessmentSSEEvent) => void;
  onTransportChange?: ((transport: EventsTransport) => void) | undefined;
}

const VALID_STAGES: readonly GradingStage[] = [
  "GRADING_QUEUED",
  "SCORING_RUBRIC",
  "VERIFYING_EVIDENCE",
  "GENERATING_COACH_PLAN",
  "COMPLETED",
  "FAILED",
];

function parseEvent(data: string): AssessmentSSEEvent | null {
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null || !("stage" in parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    const stage = rec["stage"];
    if (typeof stage !== "string" || !VALID_STAGES.some((s) => s === stage)) return null;
    return {
      stage: stage as GradingStage,
      message: typeof rec["message"] === "string" ? rec["message"] : "Evaluating assessment...",
      scorecard_id: typeof rec["scorecard_id"] === "string" ? rec["scorecard_id"] : null,
    };
  } catch {
    return null;
  }
}

/**
 * Streams grading progress from `GET /api/v1/assessments/:id/events`.
 * If the stream errors, closes early, or stays silent beyond 6000 ms,
 * falls back to polling `GET /api/v1/assessments/:id` every 4000 ms
 * (the live FastAPI backend exposes session status on that endpoint).
 */
export function subscribeToAssessmentEvents(
  sessionId: string,
  handlers: AssessmentEventHandlers,
): () => void {
  let stopped = false;
  let polling = false;
  const controller = new AbortController();
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    stopped = true;
    clearTimeout(idleTimer);
    clearTimeout(pollTimer);
    controller.abort();
  };

  const emit = (evt: AssessmentSSEEvent) => {
    if (stopped) return;
    handlers.onEvent(evt);
    if (evt.stage === "COMPLETED" || evt.stage === "FAILED") stop();
  };

  const startPolling = () => {
    if (stopped || polling) return;
    polling = true;
    clearTimeout(idleTimer);
    controller.abort();
    handlers.onTransportChange?.("POLLING");

    const tick = async () => {
      if (stopped) return;
      try {
        const session = await api.get<AssessmentSessionState>(
          `/api/v1/assessments/${encodeURIComponent(sessionId)}`,
        );
        if (session.status === "COMPLETED") {
          emit({ stage: "COMPLETED", message: "Your verified scorecard is ready." });
          return;
        }
        if (session.status === "FAILED") {
          emit({ stage: "FAILED", message: "Grading encountered an error. Please retry." });
          return;
        }
        emit({
          stage: "SCORING_RUBRIC",
          message: "Still evaluating your transcript and verifying quotes...",
        });
      } catch {
        // Keep polling transiently until COMPLETED or unmount
      }
      if (!stopped) pollTimer = setTimeout(() => void tick(), STATUS_POLL_INTERVAL_MS);
    };
    void tick();
  };

  const armIdleTimer = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(startPolling, SSE_IDLE_TIMEOUT_MS);
  };

  void (async () => {
    try {
      const transport = await getTransport();
      if (stopped) return;
      const token = useAuthStore.getState().session?.access_token;
      handlers.onTransportChange?.("SSE");
      armIdleTimer();
      await fetchEventSource(
        apiUrl(`/api/v1/assessments/${encodeURIComponent(sessionId)}/events`),
        {
          method: "GET",
          headers: {
            Accept: "text/event-stream",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: controller.signal,
          fetch: transport,
          openWhenHidden: true,
          onmessage(msg) {
            if (!msg.data) return;
            armIdleTimer();
            const evt = parseEvent(msg.data);
            if (evt) emit(evt);
          },
          onerror(err) {
            throw err;
          },
        },
      );
    } catch {
      // Fall back to polling below
    }
    startPolling();
  })();

  return stop;
}
