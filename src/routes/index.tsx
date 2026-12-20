import { createFileRoute } from "@tanstack/react-router";

import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () => pageHead("Home", "Blind technical assessment and skill verification platform."),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Unseen Talent</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Blind technical assessment and skill verification platform.
        </p>
      </div>
    </main>
  );
}
