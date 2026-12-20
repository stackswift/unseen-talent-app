import type { ReactNode } from "react";

interface SafeMarkdownProps {
  text: string;
  className?: string | undefined;
}

/**
 * Renders a safe subset of Markdown (fenced code blocks, paragraphs, blockquotes,
 * and inline `code`) purely as React elements — zero `dangerouslySetInnerHTML`.
 */
export function SafeMarkdown({ text, className }: SafeMarkdownProps) {
  const segments = (text ?? "").split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-3 text-sm leading-relaxed ${className ?? ""}`}>
      {segments.map((seg, i) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const inner = seg.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const hasLang = firstNewline > 0 && !inner.slice(0, firstNewline).includes(" ");
          const lang = hasLang ? inner.slice(0, firstNewline).trim() : "";
          const code = hasLang ? inner.slice(firstNewline + 1) : inner.replace(/^\n/, "");

          return (
            <div key={i} className="overflow-hidden rounded-lg border border-border bg-slate-950">
              {lang && (
                <div className="border-b border-slate-800 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  {lang}
                </div>
              )}
              <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-6 text-slate-100">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const blocks = seg
          .split(/\n{2,}/)
          .map((b) => b.trim())
          .filter(Boolean);

        return blocks.map((block, j) => {
          if (block.startsWith("> ")) {
            return (
              <blockquote
                key={`${i}-${j}`}
                className="border-l-2 border-primary/50 bg-secondary/60 px-3.5 py-2 text-sm italic text-foreground/90 rounded-r-md"
              >
                {renderInline(block.slice(2))}
              </blockquote>
            );
          }
          return (
            <p key={`${i}-${j}`} className="whitespace-pre-wrap text-foreground/90">
              {renderInline(block)}
            </p>
          );
        });
      })}
    </div>
  );
}

function renderInline(line: string): ReactNode[] {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.82em] text-foreground border border-border/70"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

/**
 * Displays a candidate answer with an optional verbatim `cited_evidence_quote`
 * highlighted inside a `<mark className="evidence-mark">`.
 */
export function HighlightedAnswer({
  answer,
  highlightQuote,
}: {
  answer: string;
  highlightQuote?: string | undefined;
}) {
  const safeAnswer = answer ?? "";
  const quote = highlightQuote?.trim() ?? "";
  if (!quote) {
    return (
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{safeAnswer}</p>
    );
  }

  const idx = safeAnswer.indexOf(quote);
  if (idx === -1) {
    const lowerIdx = safeAnswer.toLowerCase().indexOf(quote.toLowerCase());
    if (lowerIdx === -1) {
      return (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
          {safeAnswer}
        </p>
      );
    }
    return (
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
        {safeAnswer.slice(0, lowerIdx)}
        <mark className="evidence-mark">{safeAnswer.slice(lowerIdx, lowerIdx + quote.length)}</mark>
        {safeAnswer.slice(lowerIdx + quote.length)}
      </p>
    );
  }

  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
      {safeAnswer.slice(0, idx)}
      <mark className="evidence-mark">{safeAnswer.slice(idx, idx + quote.length)}</mark>
      {safeAnswer.slice(idx + quote.length)}
    </p>
  );
}
