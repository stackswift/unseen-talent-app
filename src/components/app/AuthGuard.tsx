import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { homePathForRole, useAuthStore } from "@/stores/authStore";
import type { UserRole } from "@/types/api";

interface RoleGuardProps {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s.hydrated);

  if (!hydrated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
        Loading workspace…
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-primary" />
        <h1 className="mt-4 text-lg font-semibold">Sign in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Please sign in to access this Unseen Talent workspace.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild>
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/register">Create account</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(session.role)) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="mt-4 text-lg font-semibold">Wrong workspace role</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You are signed in as <span className="font-mono font-medium">{session.role}</span>, which
          does not have access to this page.
        </p>
        <div className="mt-6 flex justify-center">
          <Button asChild>
            <Link to={homePathForRole(session.role)}>Go to my dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
