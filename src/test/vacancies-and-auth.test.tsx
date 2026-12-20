import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api } from "@/lib/apiClient";
import { DEMO_RANKED_ROWS } from "@/mocks/fixtures";
import { routeTree } from "@/routeTree.gen";
import { useAuthStore } from "@/stores/authStore";

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return { ...render(<RouterProvider router={router} />), router };
}

describe("Vacancy .id mapping, rankings query guard & register 409 UX", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      session: {
        access_token: "test-token",
        user_id: "usr_recruiter_demo",
        role: "RECRUITER",
        company_id: "comp_demo",
      },
      hydrated: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("unwraps { vacancies } using .id (without vacancy_id) and links to valid rankings URL", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue({
      vacancies: [
        {
          id: "vac_live_123",
          title: "Senior Go Engineer",
          role_track: "BACKEND",
          blind_jd_summary: "Build high-reliability payment settlement APIs in Go and Postgres.",
          must_have_skills: ["Go", "PostgreSQL"],
          nice_to_have_skills: [],
          min_verified_total: 7,
          rubric_weights_json: {
            fundamentals: 0.25,
            problem_solving_debugging: 0.25,
            system_tradeoffs: 0.25,
            logic_clarity: 0.25,
          },
          alpha_rubric_weight: 0.65,
          created_at: "2026-12-19T10:00:00.000Z",
          eligible_pool_count: 3,
          shortlisted_count: 1,
        },
      ],
    });

    renderAt("/recruiter");

    await screen.findByText("Senior Go Engineer");
    expect(getSpy).toHaveBeenCalledWith("/api/v1/vacancies");

    const link = screen.getByRole("link", { name: /View rankings/i });
    expect(link).toHaveAttribute("href", "/recruiter/vacancies/vac_live_123/rankings");
  });

  it("navigates to rankings using created.id when POST /api/v1/vacancies omits vacancy_id", async () => {
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      id: "vac_new_456",
      title: "Staff Backend Engineer",
      role_track: "BACKEND",
      blind_jd_summary: "Own core ledger invariants and distributed failure recovery.",
      must_have_skills: ["Go"],
      nice_to_have_skills: [],
      min_verified_total: 6,
      rubric_weights_json: {
        fundamentals: 0.25,
        problem_solving_debugging: 0.25,
        system_tradeoffs: 0.25,
        logic_clarity: 0.25,
      },
      alpha_rubric_weight: 0.65,
      created_at: "2026-12-20T10:00:00.000Z",
    });

    vi.spyOn(api, "get").mockResolvedValue({
      vacancy: {
        id: "vac_new_456",
        title: "Staff Backend Engineer",
        role_track: "BACKEND",
        blind_jd_summary: "Own core ledger invariants and distributed failure recovery.",
        must_have_skills: ["Go"],
        nice_to_have_skills: [],
        min_verified_total: 6,
        rubric_weights_json: {
          fundamentals: 0.25,
          problem_solving_debugging: 0.25,
          system_tradeoffs: 0.25,
          logic_clarity: 0.25,
        },
        alpha_rubric_weight: 0.65,
        created_at: "2026-12-20T10:00:00.000Z",
      },
      rankings: [],
    });

    const { router } = renderAt("/recruiter/vacancies/new");

    fireEvent.change(await screen.findByLabelText(/Role title/i), {
      target: { value: "Staff Backend Engineer" },
    });
    fireEvent.change(screen.getByLabelText(/Blind job summary/i), {
      target: { value: "Own core ledger invariants and distributed failure recovery." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Publish vacancy/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/v1/vacancies",
        expect.objectContaining({ title: "Staff Backend Engineer" }),
      );
      expect(router.state.location.pathname).toBe("/recruiter/vacancies/vac_new_456/rankings");
    });
  });

  it("never calls /rankings when vacancyId is literal 'undefined'", async () => {
    const getSpy = vi.spyOn(api, "get");

    renderAt("/recruiter/vacancies/undefined/rankings");

    await screen.findByText(/Invalid vacancy link/i);
    expect(getSpy).not.toHaveBeenCalled();

    const backLink = screen.getByRole("link", { name: /Back to Open Vacancies/i });
    expect(backLink).toHaveAttribute("href", "/recruiter");
  });

  it("calls /rankings when vacancyId is valid and renders ranked candidates", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue({
      vacancy: {
        id: "vac_live_123",
        title: "Senior Go Engineer",
        role_track: "BACKEND",
        blind_jd_summary: "Build high-reliability payment settlement APIs.",
        must_have_skills: ["Go"],
        nice_to_have_skills: [],
        min_verified_total: 7,
        rubric_weights_json: {
          fundamentals: 0.25,
          problem_solving_debugging: 0.25,
          system_tradeoffs: 0.25,
          logic_clarity: 0.25,
        },
        alpha_rubric_weight: 0.65,
        created_at: "2026-12-19T10:00:00.000Z",
      },
      rankings: DEMO_RANKED_ROWS,
    });

    renderAt("/recruiter/vacancies/vac_live_123/rankings");

    await screen.findByText("CAND-7F3A9C");
    expect(getSpy).toHaveBeenCalledWith("/api/v1/vacancies/vac_live_123/rankings");
  });

  it("shows a direct sign-in link on 409 Conflict during registration and prefills login email", async () => {
    useAuthStore.setState({ session: null, hydrated: true });
    vi.spyOn(api, "post").mockRejectedValue(new ApiError(409, "HTTP_409", "Conflict"));

    renderAt("/register?role=RECRUITER");

    const email = "recruiter@unseentalent.demo";
    fireEvent.change(await screen.findByLabelText(/^Email/i), {
      target: { value: email },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: "DemoPass123!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));

    await screen.findByText(/already exists/i);
    const loginLink = screen.getByRole("link", { name: new RegExp(`Sign in with ${email}`, "i") });
    fireEvent.click(loginLink);

    const loginEmailInput = await screen.findByLabelText(/^Email$/i);
    expect(loginEmailInput).toHaveValue(email);
  });
});
