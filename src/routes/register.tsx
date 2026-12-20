import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Building2, Eye, EyeOff, Loader2, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { homePathForRole, useAuthStore } from "@/stores/authStore";
import type { AuthSession, RegisterRequest } from "@/types/api";

export const Route = createFileRoute("/register")({
  validateSearch: (search: Record<string, unknown>): { role?: "CANDIDATE" | "RECRUITER" } => {
    const r = search["role"];
    if (r === "CANDIDATE" || r === "RECRUITER") return { role: r };
    return {};
  },
  head: () => pageHead("Create Account", "Register for blind screening or evidence-first hiring."),
  component: RegisterPage,
});

function RegisterPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const [role, setRole] = useState<"CANDIDATE" | "RECRUITER">(search.role ?? "CANDIDATE");

  useEffect(() => {
    if (search.role) {
      const nextRole = search.role;
      setRole((prev) => (prev !== nextRole ? nextRole : prev));
    }
  }, [search.role]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictEmail, setConflictEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setConflictEmail(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (role === "CANDIDATE" && !fullName.trim()) {
      setError(
        "Full name is required for candidates (stored privately until you consent to reveal).",
      );
      return;
    }
    if (!consent) {
      setError(
        "Please confirm consent to the 90-day raw PDF auto-deletion & blind scrubbing policy.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload: RegisterRequest = {
        email: email.trim(),
        password,
        role,
        consent_90d_ttl: true,
        ...(role === "CANDIDATE"
          ? {
              full_name: fullName.trim(),
              ...(phone.trim() ? { phone: phone.trim() } : {}),
            }
          : {
              ...(companyName.trim() ? { company_name: companyName.trim() } : {}),
            }),
      };

      const res = await api.post<AuthSession>("/api/v1/auth/register", payload, {
        skipAuth: true,
      });
      setSession(res);
      void navigate({ to: homePathForRole(res.role) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const trimmedEmail = email.trim();
        setConflictEmail(trimmedEmail);
        setError("An account with this email already exists. Please sign in instead.");
      } else {
        setError(errorMessage(err, "Could not create account. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-lg py-4 sm:py-8">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
            <p className="text-sm text-muted-foreground">
              Choose whether you are getting verified anonymously or hiring by proven skill.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1.5">
                <p>{error}</p>
                {conflictEmail && (
                  <Link
                    to="/login"
                    search={{ email: conflictEmail }}
                    className="inline-flex items-center font-medium text-primary underline underline-offset-4"
                  >
                    Sign in with {conflictEmail} →
                  </Link>
                )}
              </div>
            </div>
          )}

          <form
            method="post"
            onSubmit={(e) => void handleSubmit(e)}
            className="mt-6 space-y-5"
            noValidate
          >
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-medium text-foreground">Account type</legend>
              <div className="grid grid-cols-2 gap-3">
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition-colors ${
                    role === "CANDIDATE"
                      ? "border-primary bg-accent/60 text-accent-foreground"
                      : "border-border bg-card text-foreground hover:bg-secondary/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value="CANDIDATE"
                    checked={role === "CANDIDATE"}
                    onChange={() => setRole("CANDIDATE")}
                    className="accent-primary"
                  />
                  <UserRound className="h-4 w-4 shrink-0" />
                  <span>Candidate</span>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition-colors ${
                    role === "RECRUITER"
                      ? "border-primary bg-accent/60 text-accent-foreground"
                      : "border-border bg-card text-foreground hover:bg-secondary/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value="RECRUITER"
                    checked={role === "RECRUITER"}
                    onChange={() => setRole("RECRUITER")}
                    className="accent-primary"
                  />
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span>Recruiter</span>
                </label>
              </div>
            </fieldset>

            {role === "CANDIDATE" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-fullname">
                    Full name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="reg-fullname"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="h-11"
                  />
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    Hidden during blind screening — unlocked only after you accept an invite.
                  </p>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-phone">Phone (optional)</Label>
                  <Input
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 90000 00000"
                    className="h-11"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="reg-company">Company name</Label>
                <Input
                  id="reg-company"
                  name="company_name"
                  type="text"
                  autoComplete="organization"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Kiranaloop Technologies"
                  className="h-11"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="reg-password">
                  Password <span className="text-destructive">*</span>
                </Label>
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
                id="reg-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="h-11"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-secondary/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>
                I consent to blind PII scrubbing and the 90-day raw PDF auto-deletion policy.
                Contact details remain encrypted and private until I explicitly accept a reveal.
              </span>
            </label>

            <Button type="submit" disabled={submitting} className="h-11 w-full">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-primary underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
