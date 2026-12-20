import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { FilePlus2, LayoutList, LogOut, MailCheck, ShieldCheck, UserCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const session = useAuthStore((s) => s.session);
  const clear = useAuthStore((s) => s.clear);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isCandidate = session?.role === "CANDIDATE";
  const isRecruiter = session?.role === "RECRUITER" || session?.role === "ADMIN";

  const handleSignOut = () => {
    clear();
    void navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-background"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 group">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-xs font-bold tracking-tight text-background">
                UT
              </span>
              <span className="font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors">
                Unseen Talent
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {isCandidate && (
                <>
                  <NavLink
                    to="/candidate/onboarding"
                    active={
                      pathname.startsWith("/candidate/onboarding") ||
                      pathname.startsWith("/candidate/assessment") ||
                      pathname.startsWith("/candidate/report")
                    }
                  >
                    <UserCheck className="h-4 w-4" />
                    Blind Profile
                  </NavLink>
                  <NavLink
                    to="/candidate/invites"
                    active={
                      pathname.startsWith("/candidate/invites") ||
                      pathname.startsWith("/candidate/prep")
                    }
                  >
                    <MailCheck className="h-4 w-4" />
                    Invites &amp; Reveal
                  </NavLink>
                </>
              )}

              {isRecruiter && (
                <>
                  <NavLink
                    to="/recruiter"
                    active={pathname === "/recruiter" || pathname.includes("/rankings")}
                  >
                    <LayoutList className="h-4 w-4" />
                    Vacancies
                  </NavLink>
                  <NavLink
                    to="/recruiter/vacancies/new"
                    active={pathname === "/recruiter/vacancies/new"}
                  >
                    <FilePlus2 className="h-4 w-4" />
                    New Vacancy
                  </NavLink>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {session ? (
              <>
                {session.public_handle ? (
                  <Badge
                    variant="secondary"
                    className="hidden sm:inline-flex font-mono text-xs gap-1.5 py-1 px-2.5"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    {session.public_handle}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="hidden sm:inline-flex text-xs py-1 px-2.5">
                    Recruiter
                  </Badge>
                )}
                <Button type="button" variant="ghost" size="sm" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Get started</Link>
                </Button>
              </>
            )}
          </div>
        </div>

        {(isCandidate || isRecruiter) && (
          <nav
            aria-label="Mobile navigation"
            className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-border px-4 py-2"
          >
            {isCandidate && (
              <>
                <NavLink
                  to="/candidate/onboarding"
                  active={
                    pathname.startsWith("/candidate/onboarding") ||
                    pathname.startsWith("/candidate/assessment") ||
                    pathname.startsWith("/candidate/report")
                  }
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Blind Profile
                </NavLink>
                <NavLink
                  to="/candidate/invites"
                  active={
                    pathname.startsWith("/candidate/invites") ||
                    pathname.startsWith("/candidate/prep")
                  }
                >
                  <MailCheck className="h-3.5 w-3.5" />
                  Invites &amp; Reveal
                </NavLink>
              </>
            )}
            {isRecruiter && (
              <>
                <NavLink
                  to="/recruiter"
                  active={pathname === "/recruiter" || pathname.includes("/rankings")}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  Vacancies
                </NavLink>
                <NavLink
                  to="/recruiter/vacancies/new"
                  active={pathname === "/recruiter/vacancies/new"}
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New Vacancy
                </NavLink>
              </>
            )}
          </nav>
        )}
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {children}
      </main>

      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Unseen Talent — Blind, evidence-first technical hiring.</span>
          <span className="font-mono">
            Single-origin API · Zero identity leakage before mutual consent
          </span>
        </div>
      </footer>
    </div>
  );
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "bg-accent text-accent-foreground"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      }`}
    >
      {children}
    </Link>
  );
}
