// Root ESLint config — exists so v9 can find SOMETHING when invoked
// from the repo root (e.g. by lint-staged in the pre-commit hook).
// Per-package configs in apps/* and packages/* extend the shared base
// in packages/config/eslint.config.mjs and override as needed; this
// file just re-exports the same base so root-level invocations don't
// blow up with "couldn't find eslint.config.(js|mjs|cjs)".
export { default } from "./packages/config/eslint.config.mjs";
