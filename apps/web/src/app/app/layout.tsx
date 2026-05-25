import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { TRPCClientError } from "@trpc/client";
import { getUserBootstrap } from "@/lib/trpc/server";
import { AppShell } from "@/components/app-shell/app-shell";
import {
  UserProvider,
  type AppSettings,
  type AppUser,
} from "@/lib/user-context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  let me: AppUser;
  let settings: AppSettings;
  try {
    const bootstrap = await getUserBootstrap();
    me = bootstrap.me;
    settings = {
      defaultLevel: bootstrap.settings.defaultLevel,
      defaultDuration: bootstrap.settings.defaultDuration,
      defaultBalance: bootstrap.settings.defaultBalance,
      defaultFreshness: bootstrap.settings.defaultFreshness,
      uiTheme: bootstrap.settings.uiTheme,
      uiLanguage: bootstrap.settings.uiLanguage,
      onboardingCompleted: bootstrap.settings.onboardingCompleted,
    };
  } catch (err) {
    if (err instanceof TRPCClientError && err.data?.code === "UNAUTHORIZED") {
      redirect("/sign-in");
    }
    throw err;
  }

  return (
    <UserProvider value={{ me, settings }}>
      <AppShell>{children}</AppShell>
    </UserProvider>
  );
}
