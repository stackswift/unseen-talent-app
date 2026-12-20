import { Outlet, createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/app/AppShell";
import { RoleGuard } from "@/components/app/AuthGuard";

export const Route = createFileRoute("/recruiter")({
  component: RecruiterLayout,
});

function RecruiterLayout() {
  return (
    <AppShell>
      <RoleGuard allowedRoles={["RECRUITER", "ADMIN"]}>
        <Outlet />
      </RoleGuard>
    </AppShell>
  );
}
