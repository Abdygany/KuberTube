# Hardening pass — 2026-05-19

End-to-end audit + remediation sweep against the security/code/test findings
from three parallel audits (security, architecture, DX). Everything below is
verified locally: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm format:check`,
`pnpm build` all pass. Test count went **48 → 153**.

## Security

- **`packages/core` barrel no longer leaks server-only code into client bundles.**
  Split into `@kubertube/core` (browser-safe: filters, url, format, html, slug,
  providers, key-format, search-types) and `@kubertube/core/server` (full bundle).
  Crypto/search/key-validators are now `import "server-only"` so a stray client
  import errors at build time. ([packages/core/src/index.ts](packages/core/src/index.ts),
  [server.ts](packages/core/src/server.ts), [key-format.ts](packages/core/src/key-format.ts))
- **Dockerfiles run as non-root** (`addgroup -S app && adduser -S app -G app`).
  Web Dockerfile no longer bakes `ENCRYPTION_KEY=000...0` or other
  server-only secrets into image layers — only `NEXT_PUBLIC_API_URL` (build
  ARG). ([apps/api/Dockerfile](apps/api/Dockerfile), [apps/web/Dockerfile](apps/web/Dockerfile))
- **Next.js security headers**: CSP (with YouTube/youtube-nocookie frame-src
  allowlist), HSTS in prod, X-Frame-Options: DENY, Referrer-Policy:
  strict-origin-when-cross-origin, Permissions-Policy, COOP, x-powered-by off.
  ([apps/web/next.config.mjs](apps/web/next.config.mjs))
- **Rate limiting** (in-memory fixed window): global IP cap, tight cap on
  `/api/auth/sign-*` and `/api/auth/{forgot,reset}-password/*`, per-user
  caps on `keys.set/revalidate`, `summaries.create`, `reader.parse`.
  Returns 429 + Retry-After. ([apps/api/src/lib/rate-limit.ts](apps/api/src/lib/rate-limit.ts))
- **CSRF**: Hono `csrf()` middleware validates `Origin` against the
  `WEB_URL` allowlist on every state-changing request. ([apps/api/src/index.ts](apps/api/src/index.ts))
- **Email verification**: `requireEmailVerification` on by default in
  production (opt out via `REQUIRE_EMAIL_VERIFICATION=false`). Pluggable
  `EMAIL_PROVIDER` (default `console` for self-host). `autoSignIn`
  flipped off when verification is required. ([apps/api/src/auth.ts](apps/api/src/auth.ts))
- **Session cookie hardening**: `useSecureCookies` in prod, explicit
  `sameSite: lax`, `httpOnly: true`, `secure: isProd` defaults. 7-day
  rolling session, 1-day refresh. ([apps/api/src/auth.ts](apps/api/src/auth.ts))
- **User enumeration fixed**: `INVALID_PASSWORD`, `USER_NOT_FOUND`,
  `CREDENTIAL_ACCOUNT_NOT_FOUND` are collapsed at the network layer
  into a single `INVALID_CREDENTIALS` / 401 on `/api/auth/sign-in/*`
  and `sign-up/*`. ([apps/api/src/index.ts](apps/api/src/index.ts))
- **Prompt injection defense for Anthropic summaries**: untrusted page
  text is wrapped in `<source>…</source>`, system prompt explicitly
  instructs the model to treat it as data not instructions, source body
  is run through `neutralizeInjectionMarkers` to strip literal
  `</source>`, `[INST]`, `<|…|>`. ([apps/api/src/lib/prompt-defense.ts](apps/api/src/lib/prompt-defense.ts))
- **Markdown sanitizer (summaries)**: dropped `img`/`figure` from
  allowlist (closes beacon channel via attacker CDN), `ALLOWED_URI_REGEXP`
  pinned to `^(https?:|mailto:|#)`. ([apps/api/src/lib/markdown.ts](apps/api/src/lib/markdown.ts))
- **Reader sanitizer**: `afterSanitizeAttributes` hook forces
  `rel="noopener noreferrer"` and `referrerpolicy="no-referrer"` on
  every anchor, drops non-https `<img>` outright, sets lazy loading.
  ([apps/api/src/lib/reader.ts](apps/api/src/lib/reader.ts))
- **Thumbnail beacon closed**: resource-card `<img>` ships
  `referrerPolicy="no-referrer"` and a meaningful `alt`. ([apps/web/src/components/resources/resource-card.tsx](apps/web/src/components/resources/resource-card.tsx))
- **Logs sanitized**: `userId`/`keyId`/stack/cause never logged in prod.
  New `userTag()` hashes the id deterministically in prod, passes through
  in dev. ([apps/api/src/lib/log-redact.ts](apps/api/src/lib/log-redact.ts), [keys-helper.ts:41-50](apps/api/src/trpc/keys-helper.ts), [index.ts:onError](apps/api/src/index.ts))
- **Cache keys user-scoped**: `buildCacheKey` now takes `userId`
  (cache row no longer leaks across users); reader cache key strips
  username/password/fragment from URL before keying. ([packages/core/src/search.ts](packages/core/src/search.ts),
  [apps/api/src/lib/reader.ts](apps/api/src/lib/reader.ts))
- **Env validation tightened**: production requires `https://` on
  `BETTER_AUTH_URL` and `WEB_URL`; `BETTER_AUTH_SECRET` requires ≥32
  chars. Process refuses to boot otherwise. ([apps/api/src/env.ts](apps/api/src/env.ts))
- **Railway startCommand aligned with Dockerfile CMD** so the runtime
  matches the build. ([railway.toml:34](railway.toml))

## Architecture / code

- **Export-markdown extracted** to a pure, testable
  `lib/export-markdown.ts`. The `workspacesRouter.exportMarkdown`
  procedure is now a thin SELECT + call. Covered by 5 new unit tests.
  ([apps/api/src/lib/export-markdown.ts](apps/api/src/lib/export-markdown.ts))
- **`assertOwns*` helpers consolidated** in
  `apps/api/src/trpc/authz.ts`. Three near-duplicate copies in
  notes/resources/summaries deleted; all routers now share one
  ownership-by-JOIN implementation. ([apps/api/src/trpc/authz.ts](apps/api/src/trpc/authz.ts))
- **N+1 in `search.run` fixed**: new bulk `decryptUserKeys(...)` runs
  one SELECT and one UPDATE for `last_used_at` regardless of how many
  providers are fetched. Previous loop was 2 round trips per provider.
  `keys.revalidate` now skips the redundant `last_used_at` write that
  the subsequent `is_valid` UPDATE was overwriting anyway.
  ([apps/api/src/trpc/keys-helper.ts](apps/api/src/trpc/keys-helper.ts), [search.ts](apps/api/src/trpc/routers/search.ts))
- **Structured logging** with request-id correlation. New `log.{info,warn,error}`
  emits ndjson in prod and pretty lines in dev. `accessLog` middleware
  records method/path/status/duration/requestId per request, with UUIDs
  bucketed out of the path for bounded cardinality.
  ([apps/api/src/lib/logger.ts](apps/api/src/lib/logger.ts))

## UX

- **TipTap notes never lie about saved state**: mutation `onError`
  surfaces a banner; status pill shows "Not saved" in red instead of
  the previous always-on "Auto-saved". ([apps/web/src/components/viewer/notes-editor-impl.tsx](apps/web/src/components/viewer/notes-editor-impl.tsx))
- **Accessibility**: timecode-note delete button got a proper
  `aria-label`. (Same file.)

## Tests

153 tests passing (was 48). New coverage:

| File                                                                    | What it covers                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------- | --- | ----------------- |
| [lib/rate-limit.test.ts](apps/api/src/lib/rate-limit.test.ts)           | Fixed-window limiter: cap, reset, per-key scoping, remaining/resetAt return |
| [lib/log-redact.test.ts](apps/api/src/lib/log-redact.test.ts)           | userTag — raw in dev, hashed in prod, deterministic, `anon` fallback        |
| [lib/prompt-defense.test.ts](apps/api/src/lib/prompt-defense.test.ts)   | `<source>` / `[INST]` / `<                                                  | …   | >` neutralization |
| [lib/markdown.test.ts](apps/api/src/lib/markdown.test.ts)               | XSS payloads (script, javascript:, data:, img) filtered; safe HTML kept     |
| [lib/export-markdown.test.ts](apps/api/src/lib/export-markdown.test.ts) | Workspace markdown rendering, notes grouping, orphan filtering              |
| [trpc/routers/user.test.ts](apps/api/src/trpc/routers/user.test.ts)     | userRouter.me + deleteAccount via `createCaller` + UNAUTHORIZED path        |

## DX / CI

- **CI matrix** runs typecheck/lint/test/format:check on **Node 20.10
  AND 22** (matches package.json engines floor + recommended). Turbo
  cache restored across runs. New `db-migrate` job spins up Postgres
  16 and applies the bundled migration so a typo in `0000_initial.sql`
  fails CI. New `audit` job runs `pnpm audit --prod --audit-level=high`.
  ([.github/workflows/ci.yml](.github/workflows/ci.yml))
- **ESLint strengthened**: eqeqeq, no-throw-literal, no-return-await,
  no-implicit-coercion, prefer-const, consistent-type-imports,
  no-import-type-side-effects. Repo-wide lint stays clean. Found and
  fixed: a missing `database: drizzleAdapter(...)` in auth.ts that
  would have shipped auth without a backing store. ([packages/config/eslint.config.mjs](packages/config/eslint.config.mjs))
- **Pre-commit hook** now runs `eslint --fix` for `*.{ts,tsx,…}` in
  addition to prettier. New **pre-push hook** runs `pnpm typecheck`
  before each push. ([package.json](package.json), [.husky/pre-push](.husky/pre-push))
- **`.nvmrc` bumped 20 → 22** (was rotted, README and CI used 22).
- **`engines.pnpm` pinned** + `preinstall` `only-allow pnpm` guard
  to stop `npm install` from silently producing a broken `node_modules`.
- **Dependabot** weekly schedule with sensible grouping (types/eslint/
  drizzle/trpc/tiptap/react), GitHub Actions + Docker base images
  covered. ([.github/dependabot.yml](.github/dependabot.yml))
- **`.env.example`** rewritten — no more all-zero `ENCRYPTION_KEY`
  placeholder that reads as "this is safe", explicit "REQUIRED" labels,
  and an Optional/production-tuning section.
- **Removed stale `tsconfig.tsbuildinfo`** files (~750 KB) from
  `apps/api/` and `apps/web/`. They were never gitignored before this
  pass — `.gitignore` already had `*.tsbuildinfo`, but the existing
  files would have been included by `git add .`.

## Intentionally deferred

These showed up in the audit but require larger structural changes
than this hardening pass should attempt. Tracked as follow-ups:

- **HTTP loopback → `appRouter.createCaller` in `apps/web/src/lib/trpc/server.ts`.**
  The web container intentionally doesn't have `DATABASE_URL` /
  `ENCRYPTION_KEY` in its runtime env on Railway. Merging web+api
  into one service would remove the loopback hop on every RSC render,
  but it's a deploy-architecture decision. TODO comment in the file.
- **RSC conversions** of `(authed)/page.tsx` and `workspaces/new/page.tsx`.
  Need dev-server testing of the auth context wiring across the
  RSC boundary.
- **DB-backed integration tests** for routers via `createCaller`.
  Pure-function and tRPC-context unit tests are in; full router
  integration needs a Postgres testcontainer setup that's its own
  PR.
- **Encryption-key rotation** (`decryptSecret` accepting a `Map<version, key>`,
  re-wrap helper). DEPLOY.md still warns "losing the key bricks every
  stored key" — that's accurate today.
- **Type-aware ESLint rules** (`no-floating-promises`,
  `no-misused-promises`, `consistent-type-exports`). Requires
  `parserOptions.projectService: true` and a measurable lint-time
  cost — keep for a follow-up that benchmarks the impact.
- **i18n decision** — `app/layout.tsx` is `lang="ru"`, `uiLanguage`
  defaults to `"en"`, UI mixes both. Either remove `uiLanguage` or
  add `next-intl`. Out of scope here.
