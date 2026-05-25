"use client";

import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  text: string;
  /** Lines to show before "Show more". */
  collapsedLines?: number;
}

/**
 * YouTube-style description block. Renders the text with linkified URLs
 * preserved (we keep newline-respecting whitespace), starts collapsed at
 * `collapsedLines`, and only shows the toggle when the text actually
 * overflows — measured against the rendered DOM rather than guessed
 * from character count.
 */
export function ResourceDescription({ text, collapsedLines = 3 }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLParagraphElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // scrollHeight exceeds clientHeight when -webkit-line-clamp is truncating.
    setOverflows(el.scrollHeight - 1 > el.clientHeight);
  }, [text, collapsedLines]);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p
        ref={ref}
        className={cn(
          "whitespace-pre-wrap text-sm leading-relaxed text-foreground/90",
          !expanded && `line-clamp-${collapsedLines}`,
        )}
        // Tailwind JIT doesn't always see dynamic clamp classes — set
        // the style as a fallback so the prop is honored if a non-
        // standard value is passed.
        style={!expanded ? { WebkitLineClamp: collapsedLines } : undefined}
      >
        {text}
      </p>
      {overflows ? (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-foreground"
        >
          {expanded ? "Show less" : "Show more"}
          <ChevronDown
            className={cn(
              "h-3 w-3 transition-transform",
              expanded && "rotate-180",
            )}
          />
        </button>
      ) : null}
    </div>
  );
}
