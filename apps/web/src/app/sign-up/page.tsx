"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Check, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUp } from "@/lib/auth-client";
import { formatAuthError } from "@/lib/auth-errors";
import { cn } from "@/lib/utils";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const strength = useMemo(() => passwordStrength(password), [password]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const { error: signUpError } = await signUp.email({
        email,
        password,
        name: name || email,
      });
      if (signUpError) {
        setError(formatAuthError(signUpError, "Sign up failed"));
        return;
      }
      router.replace("/app");
      router.refresh();
    } catch (err) {
      console.error("[sign-up] request failed", err);
      setError(
        "Couldn't reach the server. Check your connection and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="30 секунд на регистрацию. Дальше — API-ключи и первый workspace."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/sign-in"
            className="font-medium text-foreground underline underline-offset-2"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="name">
            Display name <span className="text-muted">(optional)</span>
          </Label>
          <Input
            id="name"
            type="text"
            autoComplete="name"
            placeholder="How should we call you?"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {password ? (
            <PasswordStrength score={strength.score} label={strength.label} />
          ) : (
            <p className="text-[11px] text-muted">
              Минимум 8 символов. Чем длиннее — тем безопаснее.
            </p>
          )}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <Button type="submit" disabled={pending} className="mt-1">
          {pending ? (
            <>
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              Create account
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </>
          )}
        </Button>

        <ul className="space-y-1.5 pt-2 text-[11px] text-muted">
          <Bullet>Шифрование AES-256-GCM для всех чувствительных данных</Bullet>
          <Bullet>Никакого трекинга, нет аналитики, нет рассылок</Bullet>
          <Bullet>
            Удаление аккаунта — в один клик (с email-подтверждением)
          </Bullet>
        </ul>
      </form>
    </AuthShell>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span>{children}</span>
    </li>
  );
}

interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

function passwordStrength(pw: string): Strength {
  // A simple zxcvbn-shaped heuristic without the 400KB lib. We score
  // length plus character-class diversity. Not a security guarantee —
  // it's a hint to the user that "12345678" isn't actually strong.
  if (!pw) return { score: 0, label: "" };
  const len = pw.length;
  const classes =
    (/[a-z]/.test(pw) ? 1 : 0) +
    (/[A-Z]/.test(pw) ? 1 : 0) +
    (/[0-9]/.test(pw) ? 1 : 0) +
    (/[^a-zA-Z0-9]/.test(pw) ? 1 : 0);
  let score: Strength["score"] = 0;
  if (len >= 8) score = 1;
  if (len >= 10 && classes >= 2) score = 2;
  if (len >= 12 && classes >= 3) score = 3;
  if (len >= 14 && classes >= 4) score = 4;
  const label = ["Too short", "Weak", "Okay", "Strong", "Excellent"][score]!;
  return { score, label };
}

function PasswordStrength({ score, label }: Strength) {
  const tones = [
    "bg-red-500/60",
    "bg-orange-500/60",
    "bg-yellow-500/60",
    "bg-emerald-500/60",
    "bg-emerald-500",
  ];
  return (
    <div
      className="mt-0.5 flex items-center gap-2"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="flex h-1 flex-1 gap-0.5" aria-hidden>
        {Array.from({ length: 4 }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-full flex-1 rounded-full transition-colors",
              i < score ? tones[score]! : "bg-border",
            )}
          />
        ))}
      </div>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
  );
}
