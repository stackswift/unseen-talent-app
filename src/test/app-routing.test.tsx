import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("App routing", () => {
  const routesToVerify = [
    "/",
    "/login",
    "/register",
    "/candidate/onboarding",
    "/candidate/invites",
    "/recruiter",
    "/recruiter/vacancies/new",
  ];

  for (const path of routesToVerify) {
    it(`matches route ${path} instead of falling back to not found`, () => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    });
  }
});
