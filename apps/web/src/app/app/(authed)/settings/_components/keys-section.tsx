"use client";

import {
  CheckCircle2,
  ExternalLink,
  Key,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc/react";
import { providerSchema, type Provider } from "@kubertube/core/providers";
import { sanitizeKey, checkKeyFormat } from "@kubertube/core/key-format";

const PROVIDER_META: Record<
  Provider,
  {
    label: string;
    hint: string;
    placeholder: string;
    /** Whether the provider is needed for KuberTube to function at all. */
    required: boolean;
    consoleUrl: string;
    consoleLabel: string;
  }
> = {
  youtube: {
    label: "YouTube Data API",
    hint: "Free tier: ~95 searches/day. Restrict the key to YouTube Data API v3 in Google Cloud Console.",
    placeholder: "AIza...",
    required: true,
    consoleUrl: "https://console.cloud.google.com/apis/credentials",
    consoleLabel: "Google Cloud Console",
  },
  brave: {
    label: "Brave Search API",
    hint: "Free tier: 2 000 requests/month. Card required for signup but not charged on the free plan.",
    placeholder: "BSA...",
    required: true,
    consoleUrl: "https://api.search.brave.com/app/keys",
    consoleLabel: "Brave dashboard",
  },
  anthropic: {
    label: "Anthropic API",
    hint: "Optional — used for AI summaries (preferred when available). Pay-as-you-go; ~$0.001 per short summary.",
    placeholder: "sk-ant-...",
    required: false,
    consoleUrl: "https://console.anthropic.com/settings/keys",
    consoleLabel: "Anthropic Console",
  },
  gemini: {
    label: "Google Gemini",
    hint: "Optional — used as the AI summary fallback when Anthropic isn't available. Free tier is generous; get the key from Google AI Studio.",
    placeholder: "AIza...",
    required: false,
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleLabel: "Google AI Studio",
  },
};

export function KeysSection() {
  const list = trpc.keys.list.useQuery();
  const stored = list.data?.stored ?? [];
  const serverDefaults = list.data?.serverDefaults ?? {
    youtube: false,
    brave: false,
    anthropic: false,
    gemini: false,
  };

  const anyServerDefault = providerSchema.options.some(
    (p) => serverDefaults[p],
  );

  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium">API keys</h2>
          <Link
            href="/docs/api-keys"
            className="inline-flex items-center gap-1 text-xs text-muted underline hover:text-foreground"
            target="_blank"
            rel="noopener noreferrer"
          >
            Setup guide <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-xs text-muted">
          {anyServerDefault
            ? "KuberTube ships with shared default keys — you can start using the app immediately. Add your own below if you hit rate limits or want full control over quota."
            : "Add your own provider keys below."}{" "}
          Stored encrypted (AES-256-GCM) on the server. We never display the
          full key — only the last 4 characters. The key is validated against
          the provider before saving, so a bad key is rejected immediately.
        </p>
      </header>
      <div className="space-y-3">
        {providerSchema.options.map((provider) => {
          const existing = stored.find((row) => row.provider === provider);
          return (
            <ProviderRow
              key={provider}
              provider={provider}
              existing={existing}
              serverDefaultAvailable={serverDefaults[provider]}
              onChange={() => list.refetch()}
            />
          );
        })}
      </div>
    </section>
  );
}

interface ExistingKey {
  id: string;
  provider: Provider;
  keyLast4: string;
  isValid: boolean;
  lastValidatedAt: Date | null;
}

function ProviderRow({
  provider,
  existing,
  serverDefaultAvailable,
  onChange,
}: {
  provider: Provider;
  existing: ExistingKey | undefined;
  serverDefaultAvailable: boolean;
  onChange: () => void;
}) {
  const meta = PROVIDER_META[provider];
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const set = trpc.keys.set.useMutation();
  const remove = trpc.keys.delete.useMutation();
  const revalidate = trpc.keys.revalidate.useMutation();

  const busy = set.isPending || remove.isPending || revalidate.isPending;
  const cleaned = sanitizeKey(value);
  const formatError =
    value.length === 0 ? null : checkKeyFormat(provider, cleaned);
  const serverError = set.error ?? remove.error ?? revalidate.error;
  const error = serverError?.message ?? (editing ? formatError : null);

  // "Required" is only shown when neither the user nor the server has
  // a key — i.e. the feature actually wouldn't work without a BYO key.
  const showRequiredBadge =
    meta.required && !existing && !serverDefaultAvailable;
  // Show the "using default" state only when the user hasn't added
  // their own — once they do, their key wins over the fallback.
  const usingServerDefault = !existing && serverDefaultAvailable;

  async function save() {
    if (formatError) return;
    await set.mutateAsync({ provider, key: cleaned });
    setValue("");
    setEditing(false);
    onChange();
  }

  async function clear() {
    await remove.mutateAsync({ provider });
    onChange();
  }

  async function check() {
    await revalidate.mutateAsync({ provider });
    onChange();
  }

  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Key className="h-4 w-4 text-muted" />
            <span className="text-sm font-medium">{meta.label}</span>
            {showRequiredBadge ? (
              <span className="rounded-sm bg-foreground/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                Required
              </span>
            ) : null}
            {usingServerDefault ? (
              <span className="inline-flex items-center gap-1 rounded-sm bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-sky-700 dark:text-sky-300">
                Using shared default
              </span>
            ) : null}
            {existing ? (
              existing.isValid ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> Valid
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-red-600">
                  <XCircle className="h-3 w-3" /> Invalid
                </span>
              )
            ) : null}
          </div>
          <p className="text-xs text-muted">{meta.hint}</p>
          {usingServerDefault ? (
            <p className="text-xs text-muted">
              You&apos;re currently using KuberTube&apos;s shared key — quota is
              pooled with other users. Add your own to get your own quota.
            </p>
          ) : null}
          <a
            href={meta.consoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs underline hover:text-foreground"
          >
            Open {meta.consoleLabel} <ExternalLink className="h-3 w-3" />
          </a>
          {existing ? (
            <p className="font-mono text-xs text-muted">
              •••• {existing.keyLast4}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {existing ? (
            <>
              <Button variant="secondary" onClick={check} disabled={busy}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Re-check
              </Button>
              <Button variant="ghost" onClick={clear} disabled={busy}>
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Remove
              </Button>
            </>
          ) : null}
          <Button onClick={() => setEditing((v) => !v)} disabled={busy}>
            {existing ? "Replace" : "Add"}
          </Button>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-2">
          <Label htmlFor={`${provider}-input`}>New key</Label>
          <Input
            id={`${provider}-input`}
            type="password"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (set.error) set.reset();
            }}
            placeholder={meta.placeholder}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="text-[11px] text-muted">
            Paste the full key. We&apos;ll strip whitespace and surrounding
            quotes, then validate it against the provider before saving.
          </p>
          <div className="flex items-center gap-2">
            <Button
              onClick={save}
              disabled={busy || cleaned.length < 10 || !!formatError}
            >
              {set.isPending ? "Validating..." : "Validate & save"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setEditing(false)}
              disabled={busy}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
