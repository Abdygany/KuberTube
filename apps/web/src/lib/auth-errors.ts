type BetterAuthError = {
  message?: string | null;
  code?: string | null;
  status?: number;
};

const MESSAGES: Record<string, string> = {
  USER_ALREADY_EXISTS: "An account with this email already exists.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists.",
  INVALID_EMAIL: "Please enter a valid email address.",
  PASSWORD_TOO_SHORT: "Password must be at least 8 characters.",
  PASSWORD_TOO_LONG: "Password is too long.",
  // Server collapses INVALID_PASSWORD / USER_NOT_FOUND /
  // CREDENTIAL_ACCOUNT_NOT_FOUND into this generic code so the response
  // surface can't be used to enumerate emails. Keep both for forward-
  // compat in case the upstream code leaks through somewhere.
  INVALID_CREDENTIALS: "Wrong email or password.",
  INVALID_PASSWORD: "Wrong email or password.",
  INVALID_EMAIL_OR_PASSWORD: "Wrong email or password.",
  USER_NOT_FOUND: "Wrong email or password.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Wrong email or password.",
  EMAIL_NOT_VERIFIED: "Please verify your email before signing in.",
  TOO_MANY_REQUESTS: "Too many attempts. Please wait a moment and try again.",
  SESSION_EXPIRED: "Your session has expired. Please sign in again.",
  FAILED_TO_CREATE_USER:
    "Could not create your account. Please try again in a moment.",
  FAILED_TO_CREATE_SESSION:
    "Account created, but sign-in failed. Please sign in manually.",
  FAILED_TO_GET_SESSION: "Could not load your session. Please sign in again.",
};

export function formatAuthError(
  err: BetterAuthError,
  fallback: string,
): string {
  const mapped = err.code ? MESSAGES[err.code] : undefined;
  if (mapped) return mapped;
  if (typeof window !== "undefined") {
    console.warn("[auth] unmapped error code", {
      code: err.code,
      status: err.status,
      message: err.message,
    });
  }
  return err.status ? `${fallback} (${err.status})` : fallback;
}
