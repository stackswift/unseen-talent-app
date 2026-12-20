import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Loader2, Radio } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { GRADING_STAGE_ORDER } from "@/lib/rubric";
import { subscribeToAssessmentEvents, type EventsTransport } from "@/lib/sseClient";
import { isValidId } from "@/lib/vacancies";
import type { GradingStage } from "@/types/api";

export const Route = createFileRoute("/candidate/assessment/$sessionId/grading")({
  head: () =>
    pageHead("Evaluating Transcript", "Your verified rubric scorecard is being prepared."),
  component: GradingWaitingRoomPage,
});

function GradingWaitingRoomPage() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();

  const [currentStage, setCurrentStage] = useState<GradingStage>("GRADING_QUEUED");
  const [message, setMessage] = useState("Transcript sealed & queued for blind evaluation…");
  const [transport, setTransport] = useState<EventsTransport>("SSE");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;
    setFailed(false);
    setCurrentStage("GRADING_QUEUED");
    setMessage("Transcript sealed & queued for blind evaluation…");

    if (!isValidId(sessionId)) {
      setFailed(true);
      setMessage("Invalid assessment session link.");
      return;
    }

    const unsubscribe = subscribeToAssessmentEvents(sessionId, {
      onTransportChange: setTransport,
      onEvent: (evt) => {
        setCurrentStage(evt.stage);
        setMessage(evt.message);
        if (evt.stage === "FAILED") {
          setFailed(true);
          return;
        }
        if (evt.stage === "COMPLETED") {
          clearTimeout(redirectTimer);
          redirectTimer = setTimeout(() => {
            void navigate({
              to: "/candidate/report/$sessionId",
              params: { sessionId },
            });
          }, 700);
        }
      },
    });
    return () => {
      clearTimeout(redirectTimer);
      unsubscribe();
    };
  }, [sessionId, navigate]);

  const activeIdx = GRADING_STAGE_ORDER.findIndex((s) => s.stage === currentStage);

  return (
    <div className="mx-auto max-w-xl py-8 space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">Grading in progress</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
          <Badge variant="outline" className="gap-1.5 font-mono text-[11px] shrink-0">
            <Radio className="h-3 w-3 text-primary" />
            {transport === "SSE" ? "Live stream" : "4s poll"}
          </Badge>
        </div>

        {failed ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Grading could not complete automatically. You can retry opening the report.</span>
          </div>
        ) : (
          <ol className="space-y-3.5">
            {GRADING_STAGE_ORDER.map((item, idx) => {
              const done = activeIdx > idx || currentStage === "COMPLETED";
              const active = activeIdx === idx && currentStage !== "COMPLETED";
              return (
                <li
                  key={item.stage}
                  aria-current={active ? "step" : undefined}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    active
                      ? "border-primary bg-accent/45"
                      : done
                        ? "border-border bg-secondary/35"
                        : "border-border/60 opacity-60"
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-primary" />
                    ) : active ? (
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    ) : (
                      <span className="block h-5 w-5 rounded-full border-2 border-border" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="font-mono text-xs text-muted-foreground">Session {sessionId}</span>
          <Button asChild variant="outline" size="sm">
            <Link to="/candidate/report/$sessionId" params={{ sessionId }}>
              Open scorecard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
