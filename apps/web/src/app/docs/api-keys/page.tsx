import Link from "next/link";

export const metadata = {
  title: "Getting API keys · KuberTube",
  description:
    "Step-by-step setup for YouTube, Brave Search, and Anthropic API keys used by KuberTube.",
};

export default function ApiKeysGuide() {
  return (
    <article className="space-y-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Getting API keys</h1>
        <p className="text-muted">
          <strong>You don&apos;t have to do anything to get started.</strong>{" "}
          KuberTube ships with a shared default key for <strong>YouTube</strong>{" "}
          so search works out of the box — the operator-supplied{" "}
          <code>YOUTUBE_API_KEY</code> / <code>BRAVE_API_KEY</code> /{" "}
          <code>ANTHROPIC_API_KEY</code> env vars are used as a fallback
          whenever you haven&apos;t added your own.
        </p>
        <p className="text-muted">
          Add your own keys below if you want <em>your own quota</em> (rather
          than sharing the operator&apos;s with everyone else on the instance),
          full control over rate limits, or you&apos;re self-hosting and need to
          provide the defaults yourself. Stored encrypted with AES-256-GCM,
          decrypted in-memory only for the outbound provider call, never logged
          or sent to a third party.
        </p>
        <p className="text-sm text-muted">
          On this page:{" "}
          <a href="#youtube" className="underline">
            YouTube
          </a>{" "}
          ·{" "}
          <a href="#brave" className="underline">
            Brave
          </a>{" "}
          ·{" "}
          <a href="#anthropic" className="underline">
            Anthropic
          </a>{" "}
          ·{" "}
          <a href="#gemini" className="underline">
            Gemini
          </a>{" "}
          ·{" "}
          <a href="#troubleshooting" className="underline">
            Troubleshooting
          </a>{" "}
          ·{" "}
          <a href="#security" className="underline">
            Security model
          </a>
        </p>
      </header>

      <section id="youtube" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">1. YouTube Data API v3</h2>
          <span className="rounded-sm border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide">
            Optional — operator default available
          </span>
          <span className="text-xs text-muted">~5 minutes</span>
        </div>
        <p className="text-sm text-muted">
          <strong>Free tier:</strong> 10 000 quota units / day. One search costs
          ~101 units (search.list + videos.list), one Re-check costs 1 unit.
          That&apos;s ~95 searches/day — plenty for personal study, tight if you
          share the operator&apos;s default key with other users.
        </p>

        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>
            Open{" "}
            <a
              className="underline"
              href="https://console.cloud.google.com/projectcreate"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Cloud Console → Create project
            </a>
            . Name it anything (e.g. <code>kubertube</code>). Wait ~10 seconds
            for it to provision.
          </li>
          <li>
            Make sure the new project is selected in the top-left project
            switcher, then open{" "}
            <a
              className="underline"
              href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              YouTube Data API v3 → Library
            </a>{" "}
            and click <strong>Enable</strong>.
          </li>
          <li>
            Go to{" "}
            <a
              className="underline"
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
            >
              Credentials
            </a>{" "}
            → <strong>+ Create Credentials</strong> → <strong>API key</strong>.
            Copy the key — it starts with <code>AIza</code> and is ~39 chars.
          </li>
          <li>
            <strong>Important:</strong> click <strong>Edit API key</strong> on
            the new key → <strong>API restrictions</strong> →{" "}
            <strong>Restrict key</strong> → tick only{" "}
            <strong>YouTube Data API v3</strong> → Save. An unrestricted key
            that leaks gives an attacker access to every Google API in the
            project.
          </li>
          <li>
            In KuberTube, open{" "}
            <Link className="underline" href="/app/settings">
              Settings
            </Link>{" "}
            → <strong>API keys</strong> → <strong>YouTube Data API</strong> →{" "}
            <strong>Add</strong> → paste → <strong>Validate &amp; save</strong>.
            You should see a green <em>Valid</em> chip.
          </li>
        </ol>
      </section>

      <section id="brave" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">2. Brave Search API</h2>
          <span className="rounded-sm border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide">
            Required if operator hasn&apos;t set a default
          </span>
          <span className="text-xs text-muted">~3 minutes</span>
        </div>
        <p className="text-sm text-muted">
          <strong>Free tier:</strong> 2 000 queries/month, 1 query/second.
          Better Russian / non-English coverage than alternatives. A card is
          required at signup but the free plan is <em>not</em> charged.
        </p>

        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>
            Sign up at{" "}
            <a
              className="underline"
              href="https://api.search.brave.com/register"
              target="_blank"
              rel="noopener noreferrer"
            >
              api.search.brave.com/register
            </a>{" "}
            with the email you want billed.
          </li>
          <li>
            Open{" "}
            <a
              className="underline"
              href="https://api.search.brave.com/app/subscriptions"
              target="_blank"
              rel="noopener noreferrer"
            >
              Subscriptions
            </a>{" "}
            → pick the <strong>Free</strong> plan (named{" "}
            <em>Data for Search · Free</em>) → add a payment method to activate.
            Brave will not bill you while you stay under the free quota.
          </li>
          <li>
            Open{" "}
            <a
              className="underline"
              href="https://api.search.brave.com/app/keys"
              target="_blank"
              rel="noopener noreferrer"
            >
              API Keys
            </a>{" "}
            → <strong>+ Add API Key</strong>. Copy the subscription token. It
            looks like <code>BSA</code> followed by ~30 chars.
          </li>
          <li>
            In KuberTube, open{" "}
            <Link className="underline" href="/app/settings">
              Settings
            </Link>{" "}
            → <strong>API keys</strong> → <strong>Brave Search API</strong> →{" "}
            <strong>Add</strong> → paste → <strong>Validate &amp; save</strong>.
          </li>
        </ol>
      </section>

      <section id="anthropic" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">3. Anthropic API</h2>
          <span className="rounded-sm border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide">
            Optional
          </span>
          <span className="text-xs text-muted">~2 minutes</span>
        </div>
        <p className="text-sm text-muted">
          Used only for AI summaries of saved articles/videos. Skip it if you
          don&apos;t need summaries — the rest of KuberTube works without it.
        </p>
        <p className="text-sm text-muted">
          <strong>Cost:</strong> pay-as-you-go, no free tier. A short summary is
          ~$0.001 with claude-haiku, a detailed one is ~$0.005. You set the
          monthly cap on the Anthropic side.
        </p>

        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>
            Open{" "}
            <a
              className="underline"
              href="https://console.anthropic.com/settings/keys"
              target="_blank"
              rel="noopener noreferrer"
            >
              console.anthropic.com → API Keys
            </a>{" "}
            → <strong>Create Key</strong>. Workspace key is fine. Copy it — it
            starts with <code>sk-ant-</code>.
          </li>
          <li>
            Set a usage limit:{" "}
            <a
              className="underline"
              href="https://console.anthropic.com/settings/limits"
              target="_blank"
              rel="noopener noreferrer"
            >
              Settings → Limits
            </a>{" "}
            → recommend $5/month for casual use.
          </li>
          <li>
            In KuberTube, open{" "}
            <Link className="underline" href="/app/settings">
              Settings
            </Link>{" "}
            → <strong>API keys</strong> → <strong>Anthropic API</strong> →{" "}
            <strong>Add</strong> → paste → <strong>Validate &amp; save</strong>.
          </li>
        </ol>
      </section>

      <section id="gemini" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">4. Google Gemini</h2>
          <span className="rounded-sm border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide">
            Optional — operator default available
          </span>
          <span className="text-xs text-muted">~1 minute</span>
        </div>
        <p className="text-sm text-muted">
          Used as the AI summary fallback whenever an Anthropic key isn&apos;t
          available. Free tier from Google AI Studio is generous — a sensible
          &quot;no card needed&quot; default. Model:{" "}
          <code>gemini-2.5-flash</code> by default; override server-side via{" "}
          <code>GEMINI_MODEL</code>.
        </p>

        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>
            Open{" "}
            <a
              className="underline"
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google AI Studio → API keys
            </a>{" "}
            and click <strong>Create API key</strong>. Pick the project
            you&apos;d like to attach it to (a fresh one is fine).
          </li>
          <li>
            Copy the key — it starts with <code>AIza</code> and is ~39 chars,
            same shape as the YouTube one but issued by a different surface.
          </li>
          <li>
            In KuberTube, open{" "}
            <Link className="underline" href="/app/settings">
              Settings
            </Link>{" "}
            → <strong>API keys</strong> → <strong>Google Gemini</strong> →{" "}
            <strong>Add</strong> → paste → <strong>Validate &amp; save</strong>.
          </li>
        </ol>
        <p className="text-xs text-muted">
          Tip: keep your Gemini key separate from your YouTube one even if both
          come from the same Google account — the YouTube key should be
          restricted to <em>YouTube Data API v3</em> only, the Gemini key needs
          access to <em>Generative Language API</em>.
        </p>
      </section>

      <section
        id="troubleshooting"
        className="space-y-3 rounded-md border border-border bg-card p-4"
      >
        <h2 className="text-xl font-medium">Troubleshooting</h2>
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="font-medium">
              <code>Key format does not look like a Google API key</code>
            </dt>
            <dd className="mt-1 text-muted">
              You probably copied a Google OAuth client ID, not an API key.
              Re-open <em>Credentials</em> and use the <strong>API key</strong>{" "}
              row (the one that starts with <code>AIza</code>).
            </dd>
          </div>
          <div>
            <dt className="font-medium">
              <code>Provider rejected the key (unauthorized)</code>
            </dt>
            <dd className="mt-1 text-muted">
              The key is correctly formatted but the provider returned 401/403.
              For YouTube: re-check that <strong>YouTube Data API v3</strong> is
              enabled in the same project the key belongs to. For Brave:
              re-check the subscription is active. For Anthropic: the key was
              probably deleted or expired.
            </dd>
          </div>
          <div>
            <dt className="font-medium">
              <code>Provider rejected the request (bad key)</code>
            </dt>
            <dd className="mt-1 text-muted">
              The key was rejected with a 400/422. Most common cause: extra
              whitespace or a partial copy. Click <strong>Replace</strong> and
              paste again — KuberTube auto-trims whitespace.
            </dd>
          </div>
          <div>
            <dt className="font-medium">
              <code>Provider rate-limited the validation request</code>
            </dt>
            <dd className="mt-1 text-muted">
              Provider returned 429. Wait a minute and click{" "}
              <strong>Re-check</strong>. For Brave free tier, you may have
              exceeded 1 req/sec by re-checking multiple keys quickly.
            </dd>
          </div>
          <div>
            <dt className="font-medium">
              <code>Provider did not respond within 5 seconds</code>
            </dt>
            <dd className="mt-1 text-muted">
              Network or DNS issue between the API server and the provider. Try
              again. If it persists, the provider is likely having an outage —
              check{" "}
              <a
                className="underline"
                href="https://status.cloud.google.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Cloud Status
              </a>{" "}
              or{" "}
              <a
                className="underline"
                href="https://status.anthropic.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Anthropic Status
              </a>
              .
            </dd>
          </div>
          <div>
            <dt className="font-medium">
              Search returns empty even though keys are <em>Valid</em>
            </dt>
            <dd className="mt-1 text-muted">
              The key passed validation but the search query returned zero hits.
              Check the workspace filters (language, duration, freshness).
              Re-run with a broader query first.
            </dd>
          </div>
        </dl>
      </section>

      <section
        id="security"
        className="space-y-3 rounded-md border border-border bg-card p-4"
      >
        <h2 className="text-xl font-medium">How we store your keys</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            <strong>At rest:</strong> AES-256-GCM with a master key from the
            server&apos;s <code>ENCRYPTION_KEY</code> env var (32 random bytes).
          </li>
          <li>
            <strong>AAD binding:</strong> the auth tag binds the ciphertext to{" "}
            <code>userId + provider</code>. A row copied from one user&apos;s
            ciphertext cannot be replayed against another user.
          </li>
          <li>
            <strong>In transit / display:</strong> the plaintext key is never
            returned by the API. Only the last 4 characters are sent to the UI,
            used for visual confirmation only.
          </li>
          <li>
            <strong>In use:</strong> decrypted in-memory immediately before the
            outbound provider call, never logged, garbage-collected after.
          </li>
          <li>
            <strong>Operator-default keys:</strong> set via{" "}
            <code>YOUTUBE_API_KEY</code> / <code>BRAVE_API_KEY</code> /{" "}
            <code>ANTHROPIC_API_KEY</code> env vars on the server. They&apos;re
            shared across every signed-in user that hasn&apos;t added their own
            — quota is pooled. The keys live in process env only, never in the
            database.
          </li>
          <li>
            <strong>If you self-host:</strong> losing{" "}
            <code>ENCRYPTION_KEY</code> means every stored key becomes
            permanently unreadable — back it up out-of-band.
          </li>
        </ul>
      </section>
    </article>
  );
}
