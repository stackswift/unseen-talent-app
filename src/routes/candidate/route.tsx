import { Outlet, createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/app/AppShell";
import { RoleGuard } from "@/components/app/AuthGuard";

export const Route = createFileRoute("/candidate")({
  component: CandidateLayout,
});

function CandidateLayout() {
  return (
    <AppShell>
      <RoleGuard allowedRoles={["CANDIDATE"]}>
        <Outlet />
      </RoleGuard>
    </AppShell>
  );
}
