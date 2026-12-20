import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { homePathForRole, useAuthStore } from "@/stores/authStore";
import type { AuthSession, LoginRequest } from "@/types/api";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { email?: string } => {
    const e = search["email"];
    if (typeof e === "string" && e.trim()) return { email: e.trim() };
    return {};
  },
  head: () => pageHead("Sign In", "Sign in to your Unseen Talent workspace."),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const [email, setEmail] = useState(search.email ?? "");

  useEffect(() => {
    if (search.email) {
      const nextEmail = search.email;
      setEmail((prev) => (prev !== nextEmail ? nextEmail : prev));
    }
  }, [search.email]);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateEmail = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return "Enter your email address.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "Enter a valid email address.";
    return null;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    const eErr = validateEmail(email);
    setEmailError(eErr);
    if (eErr || !password) {
      if (!password) setSubmitError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const payload: LoginRequest = { email: email.trim(), password };
      const res = await api.post<AuthSession>("/api/v1/auth/login", payload, { skipAuth: true });
      setSession(res);
      void navigate({ to: homePathForRole(res.role) });
    } catch (err) {
      setSubmitError(errorMessage(err, "Invalid email or password."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-4 sm:py-8">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              Access your blind candidate profile or recruiter shortlist workspace.
            </p>
          </div>

          {submitError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <form
            method="post"
            onSubmit={(e) => void handleSubmit(e)}
            className="mt-6 space-y-5"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                required
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? "login-email-err" : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                onBlur={() => {
                  if (email) setEmailError(validateEmail(email));
                }}
                placeholder="you@example.com"
                className="h-11"
              />
              {emailError && (
                <p id="login-email-err" className="text-xs text-destructive">
                  {emailError}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <button
                  type="button"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <Input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11"
              />
            </div>

            <Button type="submit" disabled={submitting} className="h-11 w-full">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            New to Unseen Talent?{" "}
            <Link to="/register" className="font-medium text-primary underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
