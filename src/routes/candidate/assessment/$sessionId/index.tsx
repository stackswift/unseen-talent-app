import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, CloudOff, Loader2, Send, Wifi } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { SafeMarkdown } from "@/components/app/SafeMarkdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/apiClient";
import { pageHead } from "@/lib/head";
import { DIMENSION_LABELS } from "@/lib/rubric";
import { isValidId } from "@/lib/vacancies";
import { clearDraft, getDraftStore } from "@/stores/draftStore";
import type {
  AssessmentSessionState,
  SaveDraftRequest,
  SubmitTurnRequest,
  SubmitTurnResponse,
} from "@/types/api";

export const Route = createFileRoute("/candidate/assessment/$sessionId/")({
  head: () => pageHead("Adaptive Interview", "Live technical assessment with offline-safe drafts."),
  component: InterviewRoomPage,
});

function InterviewRoomPage() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState<AssessmentSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [answer, setAnswer] = useState("");
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "offline">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Passive integrity telemetry (no camera/clipboard permission prompts)
  const turnStartRef = useRef<number>(Date.now());
  const pasteCharsRef = useRef<number>(0);
  const pasteCountRef = useRef<number>(0);
  const blurCountRef = useRef<number>(0);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestDraftRef = useRef<{ turnIndex: number | null; answer: string }>({
    turnIndex: null,
    answer: "",
  });

  const turns = session?.turns ?? [];
  const activeTurn = turns.find((t) => t.answer_text === null) ?? null;
  const completedTurns = turns.filter((t) => t.answer_text !== null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSession(null);
    if (!isValidId(sessionId)) {
      setLoading(false);
      setError("Invalid assessment session link.");
      return;
    }
    api
      .get<AssessmentSessionState>(`/api/v1/assessments/${encodeURIComponent(sessionId)}`)
      .then((res) => {
        if (!active) return;
        if (res.status === "GRADING_QUEUED" || res.status === "FAILED") {
          void navigate({
            to: "/candidate/assessment/$sessionId/grading",
            params: { sessionId },
          });
          return;
        }
        if (res.status === "COMPLETED") {
          void navigate({
            to: "/candidate/report/$sessionId",
            params: { sessionId },
          });
          return;
        }
        if (res.status === "EXPIRED") {
          setError("This assessment session has expired. Please start a new session.");
          return;
        }
        setSession(res);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err, "Could not load assessment session."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId, navigate]);

  // Restore localStorage draft (newest timestamp wins) when active turn changes
  useEffect(() => {
    if (!session || !activeTurn) return;
    const store = getDraftStore(session.session_id, activeTurn.turn_index);
    const local = store.getState();
    const rawServerTime = session.draft_updated_at ? Date.parse(session.draft_updated_at) : 0;
    const serverTime = Number.isFinite(rawServerTime) ? rawServerTime : 0;

    if (local.updatedAt > serverTime && local.text) {
      setAnswer(local.text);
      setSyncState(navigator.onLine ? "idle" : "offline");
    } else if (session.draft_answer) {
      setAnswer(session.draft_answer);
      store.getState().applyServerDraft(session.draft_answer, serverTime || Date.now());
      setSyncState("saved");
    } else {
      setAnswer("");
      setSyncState("idle");
    }

    turnStartRef.current = Date.now();
    pasteCharsRef.current = 0;
    pasteCountRef.current = 0;
    blurCountRef.current = 0;
  }, [session, activeTurn?.turn_index]); // eslint-disable-line react-hooks/exhaustive-deps

  const flushDraft = useCallback(
    async (turnIndex: number, text: string) => {
      if (!navigator.onLine) {
        setSyncState("offline");
        return;
      }
      const store = getDraftStore(sessionId, turnIndex);
      const updatedAt = store.getState().updatedAt || Date.now();
      setSyncState("saving");
      try {
        const payload: SaveDraftRequest = {
          turn_index: turnIndex,
          draft_text: text,
          client_updated_at: new Date(updatedAt).toISOString(),
        };
        await api.put(`/api/v1/assessments/${encodeURIComponent(sessionId)}/draft`, payload);
        store.getState().markSynced(updatedAt);
        setSyncState("saved");
      } catch {
        setSyncState(navigator.onLine ? "idle" : "offline");
      }
    },
    [sessionId],
  );

  useEffect(() => {
    latestDraftRef.current = { turnIndex: activeTurn?.turn_index ?? null, answer };
  }, [activeTurn?.turn_index, answer]);

  // Track tab blur passively and sync draft when coming back online
  useEffect(() => {
    const onBlur = () => {
      blurCountRef.current += 1;
    };
    const onOffline = () => setSyncState("offline");
    const onOnline = () => {
      const { turnIndex, answer: currentAnswer } = latestDraftRef.current;
      if (turnIndex !== null && currentAnswer.trim()) {
        void flushDraft(turnIndex, currentAnswer);
      } else {
        setSyncState("idle");
      }
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [flushDraft]);

  // Cancel any pending debounced draft sync only on turn/session change or unmount
  useEffect(() => {
    return () => {
      clearTimeout(syncTimerRef.current);
    };
  }, [sessionId, activeTurn?.turn_index]);

  const handleAnswerChange = (val: string) => {
    setAnswer(val);
    if (!activeTurn) return;
    getDraftStore(sessionId, activeTurn.turn_index).getState().setText(val);
    if (!navigator.onLine) {
      setSyncState("offline");
      return;
    }
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      void flushDraft(activeTurn.turn_index, val);
    }, 2500);
  };

  const submitTurn = async () => {
    if (!session || !activeTurn) return;
    const trimmed = answer.trim();
    if (trimmed.length < 20) {
      setError("Please write at least 20 characters explaining your technical reasoning.");
      return;
    }

    setError(null);
    setSubmitting(true);
    setConfirmFinishOpen(false);
    clearTimeout(syncTimerRef.current);

    const payload: SubmitTurnRequest = {
      turn_index: activeTurn.turn_index,
      answer_text: trimmed,
      response_latency_ms: Math.max(0, Date.now() - turnStartRef.current),
      paste_char_ratio: Math.min(
        1,
        trimmed.length > 0 ? pasteCharsRef.current / trimmed.length : 0,
      ),
      paste_event_count: pasteCountRef.current,
      tab_blur_count: blurCountRef.current,
    };

    try {
      const res = await api.post<SubmitTurnResponse>(
        `/api/v1/assessments/${encodeURIComponent(sessionId)}/turn`,
        payload,
      );
      clearDraft(sessionId, activeTurn.turn_index);

      if (res.status === "GRADING_QUEUED") {
        toast.success("Interview submitted! Starting blind rubric evaluation.");
        void navigate({
          to: "/candidate/assessment/$sessionId/grading",
          params: { sessionId },
        });
        return;
      }

      setSession((prev) => {
        if (!prev) return prev;
        const updatedTurns = prev.turns.map((t) =>
          t.turn_index === activeTurn.turn_index
            ? { ...t, answer_text: trimmed, response_latency_ms: payload.response_latency_ms }
            : t,
        );
        return {
          ...prev,
          current_turn: res.next_turn.turn_index,
          turns: [...updatedTurns, res.next_turn],
          draft_answer: "",
          draft_updated_at: undefined,
        };
      });
      setAnswer("");
      setSyncState("idle");
      toast.success(`Turn ${activeTurn.turn_index} saved. Next scenario loaded.`);
    } catch (err) {
      setError(errorMessage(err, "Failed to submit answer. Your draft is saved locally."));
    } finally {
      setSubmitting(false);
    }
  };

  const isPotentiallyFinal =
    session && activeTurn ? activeTurn.turn_index >= session.min_turns : false;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading interview session…
      </div>
    );
  }

  if (!session || !activeTurn) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold">Interview session unavailable</h1>
        <p className="text-sm text-muted-foreground">
          {error ?? "This assessment session could not be loaded."}
        </p>
        <Button onClick={() => void navigate({ to: "/candidate/onboarding" })}>
          Back to blind profile
        </Button>
      </div>
    );
  }

  const progressPct = Math.min(100, Math.round((activeTurn.turn_index / session.max_turns) * 100));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header & progress */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              {session.public_handle}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              {DIMENSION_LABELS[activeTurn.target_dimension]}
            </Badge>
            <Badge variant="outline" className="text-xs font-mono">
              L{activeTurn.difficulty_level}
            </Badge>
          </div>

          <SyncStatusPill state={syncState} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Turn <strong className="text-foreground">{activeTurn.turn_index}</strong> of{" "}
              {session.min_turns}–{session.max_turns} adaptive scenarios
            </span>
            <span className="font-mono tabular-nums">{progressPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Previous turns summary */}
      {completedTurns.length > 0 && (
        <details className="rounded-xl border border-border bg-secondary/35 px-4 py-3">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Completed turns ({completedTurns.length})
          </summary>
          <div className="mt-4 space-y-4">
            {completedTurns.map((t) => (
              <div
                key={t.turn_index}
                className="space-y-2 border-t border-border pt-3 first:border-t-0 first:pt-0"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-foreground">
                    Turn #{t.turn_index}
                  </span>
                  <span className="text-muted-foreground">
                    {DIMENSION_LABELS[t.target_dimension]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">{t.question_text}</p>
                <p className="rounded-lg bg-card p-3 text-xs leading-relaxed border border-border whitespace-pre-wrap">
                  {t.answer_text}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Active question */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h1 className="text-base font-semibold tracking-tight">
            Scenario #{activeTurn.turn_index} — {DIMENSION_LABELS[activeTurn.target_dimension]}
          </h1>
        </div>
        <SafeMarkdown text={activeTurn.question_text} />
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Answer composer */}
      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="space-y-1">
          <label htmlFor="answer-composer" className="text-sm font-semibold text-foreground">
            Your engineering explanation
          </label>
          <p className="text-xs text-muted-foreground">
            Be concrete: reference columns, constraints, failure modes, and trade-offs. Drafts are
            saved synchronously on your device and synced automatically when online.
          </p>
        </div>

        <Textarea
          id="answer-composer"
          rows={9}
          value={answer}
          onChange={(e) => handleAnswerChange(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            pasteCharsRef.current += pasted.length;
            pasteCountRef.current += 1;
          }}
          placeholder="Walk through your diagnosis, exact query/mechanism, and trade-off…"
          className="font-mono text-sm leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {answer.trim().length} characters
          </span>

          <Button
            type="button"
            disabled={submitting || answer.trim().length < 20}
            onClick={() => {
              if (isPotentiallyFinal) {
                setConfirmFinishOpen(true);
              } else {
                void submitTurn();
              }
            }}
            className="h-11 px-6"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                {isPotentiallyFinal ? "Submit turn" : "Submit & continue"}
              </>
            )}
          </Button>
        </div>
      </section>

      <Dialog open={confirmFinishOpen} onOpenChange={setConfirmFinishOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Turn #{activeTurn.turn_index}?</DialogTitle>
            <DialogDescription>
              You&apos;ve reached the adaptive completion window ({session.min_turns}–
              {session.max_turns} turns). Depending on evidence confidence, submitting this answer
              may seal your transcript and begin blind rubric grading.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmFinishOpen(false)}
              autoFocus
            >
              Keep editing
            </Button>
            <Button type="button" onClick={() => void submitTurn()}>
              Confirm &amp; submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SyncStatusPill({ state }: { state: "idle" | "saving" | "saved" | "offline" }) {
  if (state === "offline") {
    return (
      <Badge
        variant="outline"
        className="gap-1.5 border-amber-500/40 bg-amber-50 text-amber-800 text-xs"
      >
        <CloudOff className="h-3.5 w-3.5" />
        Offline — saved on device
      </Badge>
    );
  }
  if (state === "saving") {
    return (
      <Badge variant="secondary" className="gap-1.5 text-xs">
        <Loader2 className="h-3 w-3 animate-spin" />
        Syncing draft…
      </Badge>
    );
  }
  if (state === "saved") {
    return (
      <Badge variant="outline" className="gap-1.5 border-primary/30 text-primary text-xs">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Saved to cloud
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1.5 text-muted-foreground text-xs">
      <Wifi className="h-3.5 w-3.5" />
      Draft ready
    </Badge>
  );
}
