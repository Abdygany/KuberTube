import Link from "next/link";
import { GoogleCse } from "@/components/web-search/google-cse";

export const metadata = {
  title: "Web search · KuberTube",
  description:
    "Search the web via Google Programmable Search. Complements KuberTube's curated workspace search.",
};

export default function WebSearchPage() {
  // CX is intentionally a public identifier (Google embeds it in
  // client HTML). Reading it here means it's substituted at build
  // time into the client bundle — no runtime fetch needed.
  const cx = process.env.NEXT_PUBLIC_GOOGLE_CSE_CX;

  return (
    <div className="mx-auto flex min-h-screen flex-col">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-6">
          <Link href="/" className="text-sm font-semibold">
            KuberTube
          </Link>
          <nav className="text-sm">
            <Link href="/docs" className="text-muted hover:text-foreground">
              Docs
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-6 py-10">
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold">Web search</h1>
          <p className="text-sm text-muted">
            General-purpose Google search, powered by a Programmable Search
            Engine. Useful for one-off lookups. For workspace-scoped research
            (with filters, level, and saved resources), use{" "}
            <Link
              href="/app"
              className="underline underline-offset-2 hover:text-foreground"
            >
              the app
            </Link>{" "}
            instead.
          </p>
        </div>

        <div className="mt-6">
          <GoogleCse cx={cx} />
        </div>
      </main>
    </div>
  );
}
