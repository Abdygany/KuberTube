"use client";

import { useEffect, useState } from "react";

/**
 * A thin accent-colored bar pinned to the top of the viewport that
 * tracks scroll progress through the article. We measure against the
 * document height rather than a target element so the bar reaches 100%
 * exactly when the reader hits the bottom of the page (which on long
 * articles is what people intuitively call "the end").
 */
export function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let pending: number | null = null;
    function measure() {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setProgress(0);
        return;
      }
      const ratio = Math.min(1, Math.max(0, window.scrollY / total));
      setProgress(ratio);
    }
    function onScroll() {
      if (pending !== null) cancelAnimationFrame(pending);
      pending = requestAnimationFrame(measure);
    }
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (pending !== null) cancelAnimationFrame(pending);
    };
  }, []);

  return (
    <div
      className="fixed inset-x-0 top-0 z-40 h-0.5 bg-transparent"
      aria-hidden
    >
      <div
        className="h-full bg-accent transition-[width] duration-75 ease-out"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  );
}
