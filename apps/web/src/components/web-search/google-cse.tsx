"use client";

import Script from "next/script";

/**
 * Google Programmable Search Engine (Custom Search Engine) widget.
 *
 * The CX is a Google-issued public identifier — by design it ships in
 * client HTML. We still read it from `NEXT_PUBLIC_GOOGLE_CSE_CX` so the
 * value isn't hardcoded across environments. If it isn't set the
 * component renders an actionable empty state instead of a blank box.
 *
 * The script is loaded `afterInteractive` so it never blocks the
 * critical-path render. cse.js mutates the `.gcse-search` div in place,
 * which is fine for a one-shot route.
 *
 * Note for self-hosters: the page hosting this component needs CSP
 * allowances for `https://cse.google.com`, `https://www.google.com`,
 * `https://*.gstatic.com`, and `https://*.googleusercontent.com`. The
 * `/web-search` route in this app applies them in `next.config.mjs`.
 */
export function GoogleCse({ cx }: { cx: string | undefined }) {
  if (!cx) {
    return (
      <div className="rounded-md border border-border bg-card p-6 text-sm text-muted">
        <p className="font-medium text-foreground">
          Google Custom Search isn&apos;t configured.
        </p>
        <p className="mt-2">
          Set <code>NEXT_PUBLIC_GOOGLE_CSE_CX</code> in your <code>.env</code>{" "}
          to the CX of a search engine you created at{" "}
          <a
            href="https://programmablesearchengine.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            programmablesearchengine.google.com
          </a>
          , then redeploy.
        </p>
      </div>
    );
  }

  return (
    <>
      <Script
        id="google-cse"
        strategy="afterInteractive"
        src={`https://cse.google.com/cse.js?cx=${encodeURIComponent(cx)}`}
      />
      {/* cse.js looks for this and inflates it into the full UI. */}
      <div className="gcse-search" />
    </>
  );
}
