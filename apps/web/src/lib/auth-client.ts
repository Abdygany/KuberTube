import { createAuthClient } from "better-auth/react";

const envURL = process.env.NEXT_PUBLIC_API_URL;

if (!envURL && process.env.NODE_ENV === "production") {
  throw new Error(
    "NEXT_PUBLIC_API_URL is required in production. " +
      "Set it to the public URL of the api service before building the web app.",
  );
}

const baseURL = envURL ?? "http://localhost:3001";

export const authClient = createAuthClient({ baseURL });

export const { signIn, signUp, signOut, useSession } = authClient;
