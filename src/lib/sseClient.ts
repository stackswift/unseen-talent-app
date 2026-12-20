import { fetchEventSource } from "@microsoft/fetch-event-source";

import { api, apiUrl, getTransport } from "@/lib/apiClient";
import { useAuthStore } from "@/stores/authStore";
import type { AssessmentSSEEvent, AssessmentStatus, AssessmentStatusResponse } from "@/types/api";

export const SSE_IDLE_TIMEOUT_MS = 5000;
export const STATUS_POLL_INTERVAL_MS = 4000;

export type EventsTransport = "SSE" | "POLLING";

export interface AssessmentEventHandlers {
  onStatus: (status: AssessmentStatus) => void;
  onTransportChange?: (transport: EventsTransport) => void;
}

const STATUSES: readonly AssessmentStatus[] = [
  "IN_PROGRESS",
  "GRADING_QUEUED",
  "SCORING_RUBRIC",
  "GENERATING_COACH_PLAN",
  "COMPLETED",
];

function parseEvent(data: string): AssessmentSSEEvent | null {
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null || !("status" in parsed)) return null;
    const status = parsed.status;
    if (typeof status !== "string" || !STATUSES.some((s) => s === status)) return null;
    return parsed as AssessmentSSEEvent;
  } catch {
    return null;
  }
}

/**
 * Streams grading progress from `GET /api/v1/assessments/:id/events`.
 * If the stream errors, closes early, or stays silent for more than 5000 ms,
 * falls back to polling `GET /api/v1/assessments/:id/status` every 4000 ms.
 * Returns an unsubscribe function.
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

  const emit = (status: AssessmentStatus) => {
    if (stopped) return;
    handlers.onStatus(status);
    if (status === "COMPLETED") stop();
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
        const res = await api.get<AssessmentStatusResponse>(
          `/api/v1/assessments/${sessionId}/status`,
        );
        emit(res.status);
      } catch {
        // keep polling; the next tick may succeed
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
      const token = useAuthStore.getState().accessToken;
      handlers.onTransportChange?.("SSE");
      armIdleTimer();
      await fetchEventSource(apiUrl(`/api/v1/assessments/${sessionId}/events`), {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
        fetch: transport,
        openWhenHidden: true,
        onmessage(msg) {
          if (!msg.data) return;
          armIdleTimer();
          const evt = parseEvent(msg.data);
          if (evt) emit(evt.status);
        },
        onerror(err) {
          // Rethrowing disables the library's own retry loop; we poll instead.
          throw err;
        },
      });
    } catch {
      // handled below
    }
    // Stream ended (closed or errored) before COMPLETED.
    startPolling();
  })();

  return stop;
}
