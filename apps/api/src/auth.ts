import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb, accounts, sessions, users, verifications } from "@kubertube/db";
import { env } from "./env";

const isProd = process.env.NODE_ENV === "production";

// Email verification is required in production by default, but can be
// disabled explicitly with REQUIRE_EMAIL_VERIFICATION=false (e.g., for
// internal staging without an email provider). In development it's off
// so contributors don't need to wire SMTP to run the app.
const requireEmailVerification = process.env.REQUIRE_EMAIL_VERIFICATION
  ? process.env.REQUIRE_EMAIL_VERIFICATION === "true"
  : isProd;

/**
 * Pluggable verification-email sender. Default "console" adapter prints
 * the link to the server log — fine for self-host evaluation and dev.
 * Hook a real provider (Resend, Postmark, SES) by checking
 * EMAIL_PROVIDER and reading the matching env vars.
 */
async function sendVerificationEmail(payload: {
  user: { email: string };
  url: string;
}): Promise<void> {
  const provider = process.env.EMAIL_PROVIDER ?? "console";
  if (provider === "console") {
    // Don't log the user's email at info level in production to keep
    // it out of shared log sinks; the URL is the actionable part.
    console.log(
      `[auth] verification link issued (provider=console): ${payload.url}`,
    );
    return;
  }
  // TODO: wire Resend / Postmark / SES adapters when EMAIL_PROVIDER set.
  throw new Error(
    `[auth] EMAIL_PROVIDER=${provider} is set but no adapter is wired.`,
  );
}

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.WEB_URL],
  emailAndPassword: {
    enabled: true,
    // autoSignIn skipped when verification is required so we don't
    // give a signed-in session to an unverified email.
    autoSignIn: !requireEmailVerification,
    requireEmailVerification,
  },
  emailVerification: {
    sendOnSignUp: requireEmailVerification,
    autoSignInAfterVerification: true,
    sendVerificationEmail: sendVerificationEmail,
  },
  user: {
    fields: {
      name: "displayName",
    },
  },
  session: {
    // 7-day rolling session window — explicit instead of relying on
    // Better Auth defaults so the value can be audited from here.
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
    // Force Secure + SameSite=Lax in production. We can't pick `strict`
    // because the auth callback after email verification is a top-level
    // navigation from an external mail client.
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      sameSite: "lax",
      secure: isProd,
      httpOnly: true,
    },
  },
  database: drizzleAdapter(getDb(env.DATABASE_URL), {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
    },
  }),
});

export type Auth = typeof auth;
