import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/apiClient";
import { DEMO_SCORECARD, createDemoSession } from "@/mocks/fixtures";
import { routeTree } from "@/routeTree.gen";
import { useAuthStore } from "@/stores/authStore";
import { useCoachChecklistStore } from "@/stores/coachChecklistStore";
import type { ScorecardReportResponse } from "@/types/api";

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    context: { queryClient: new QueryClient() },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(<RouterProvider router={router} />);
}

describe("Scorecard React Error #185 & InterviewRoom draft auto-sync", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      session: {
        access_token: "test-token",
        user_id: "cand_7f3a9c",
        role: "CANDIDATE",
        public_handle: "CAND-7F3A9C",
      },
      hydrated: true,
    });
    useCoachChecklistStore.setState({ done: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renders scorecard without React Error #185 and toggles checklist items", async () => {
    const sessionId = "sess_test_185";
    vi.spyOn(api, "get").mockResolvedValue({ ...DEMO_SCORECARD, session_id: sessionId });

    renderAt(`/candidate/report/${sessionId}`);

    await screen.findByRole("heading", { name: /Verified Technical Scorecard/i });
    expect(screen.getByText("10")).toBeInTheDocument();

    const firstTask = DEMO_SCORECARD.coaching_plan.priority_gaps[0]!;
    expect(screen.getByText(firstTask.concrete_practice_task)).toBeInTheDocument();
    const quote = DEMO_SCORECARD.evaluations[0]!.cited_evidence_quote;
    expect(screen.getAllByText((content) => content.includes(quote)).length).toBeGreaterThan(0);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBe(DEMO_SCORECARD.coaching_plan.priority_gaps.length);

    const firstCheckbox = checkboxes[0]!;
    expect(firstCheckbox).not.toBeChecked();

    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).toBeChecked();
    expect(useCoachChecklistStore.getState().done[sessionId]).toEqual([
      `${firstTask.target_dimension}-0`,
    ]);

    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).not.toBeChecked();
    expect(useCoachChecklistStore.getState().done[sessionId]).toEqual([]);
  });

  it("renders scorecard cleanly when backend returns null arrays", async () => {
    const sessionId = "sess_test_nulls";
    const nullableReport = {
      ...DEMO_SCORECARD,
      session_id: sessionId,
      verified_skills: null,
      turns: null,
      coaching_plan: {
        summary_encouragement: "Keep practicing.",
        priority_gaps: null,
        mock_drill_questions: null,
      },
    } as unknown as ScorecardReportResponse;

    vi.spyOn(api, "get").mockResolvedValue(nullableReport);

    renderAt(`/candidate/report/${sessionId}`);

    await screen.findByRole("heading", { name: /Verified Technical Scorecard/i });
    expect(screen.getByText("Keep practicing.")).toBeInTheDocument();
  });

  it("fires debounced draft auto-sync after typing in InterviewRoomPage", async () => {
    const sessionId = "sess_draft_test";
    const demoSession = createDemoSession(sessionId);
    demoSession.turns = [{ ...demoSession.turns[0]!, answer_text: null }];

    vi.spyOn(api, "get").mockResolvedValue(demoSession);
    const putSpy = vi.spyOn(api, "put").mockResolvedValue({
      session_id: sessionId,
      turn_index: 1,
      draft_updated_at: new Date().toISOString(),
    });

    renderAt(`/candidate/assessment/${sessionId}`);
    const textarea = await screen.findByLabelText(/Your engineering explanation/i);

    vi.useFakeTimers();
    const answerText =
      "Equality columns first in the composite B-tree index, then created_at DESC.";
    fireEvent.change(textarea, { target: { value: answerText } });

    expect(putSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600);
    });

    vi.useRealTimers();
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        `/api/v1/assessments/${sessionId}/draft`,
        expect.objectContaining({
          turn_index: 1,
          draft_text: answerText,
        }),
      );
    });
  });
});
