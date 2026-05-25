"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  forwardRef,
} from "react";
import YouTube, {
  type YouTubePlayer as Player,
  type YouTubeEvent,
} from "react-youtube";

export interface YouTubePlayerHandle {
  /** Current playback head in seconds. Returns 0 if the player isn't ready. */
  getCurrentTime(): number;
  /** Reported duration in seconds (0 if unknown). */
  getDuration(): number;
  /** Seek and resume playback if `play` is true. */
  seekTo(seconds: number, play?: boolean): void;
  play(): void;
  pause(): void;
  isPlaying(): boolean;
  /** YouTube playback rates: 0.25 0.5 0.75 1 1.25 1.5 1.75 2. */
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  toggleMute(): void;
}

interface Props {
  videoId: string;
  initialSeconds: number;
  onPlayerReady?: (handle: YouTubePlayerHandle) => void;
  /** Fired every `progressIntervalMs` while playing AND on pause/end. */
  onProgress?: (seconds: number, kind: "tick" | "pause" | "end") => void;
  /** Fired ~4 times/sec while playing — used for live UI like progress bar
   *  underneath the player and "currently at X:XX" indicators in notes. */
  onTimeUpdate?: (seconds: number) => void;
  progressIntervalMs?: number;
  /** Disables the doc-level keyboard handler — useful when this player is
   *  embedded in a context that already routes keys (e.g., a modal). */
  keyboardEnabled?: boolean;
}

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/**
 * Wraps `react-youtube` with the parameters PROJECT.pdf §6 mandates
 * (`rel=0`, `modestbranding=1`, `iv_load_policy=3`, `enablejsapi=1`)
 * and intercepts the `ENDED` state to hide the recommendation grid.
 *
 * Adds:
 *  - Imperative API: seekTo / play / pause / mute / rate.
 *  - `onTimeUpdate` ~250ms tick for live progress UI (decoupled from the
 *    persisted `onProgress` save tick).
 *  - Document-level keyboard shortcuts (Space, K, J, L, ←, →, M, 0–9,
 *    `<`, `>`) when no text input is focused. Mirrors YouTube's keymap.
 */
export const YouTubePlayer = forwardRef<YouTubePlayerHandle, Props>(
  function YouTubePlayer(
    {
      videoId,
      initialSeconds,
      onPlayerReady,
      onProgress,
      onTimeUpdate,
      progressIntervalMs = 10_000,
      keyboardEnabled = true,
    }: Props,
    forwardedRef,
  ) {
    const playerRef = useRef<Player | null>(null);
    const onProgressRef = useRef(onProgress);
    onProgressRef.current = onProgress;
    const onReadyRef = useRef(onPlayerReady);
    onReadyRef.current = onPlayerReady;
    const onTickRef = useRef(onTimeUpdate);
    onTickRef.current = onTimeUpdate;

    const [hintVisible, setHintVisible] = useState<string | null>(null);
    const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    function flashHint(label: string) {
      setHintVisible(label);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      hintTimerRef.current = setTimeout(() => setHintVisible(null), 700);
    }

    // Persisted progress tick — fires the slow interval used to save
    // playback position to the DB.
    useEffect(() => {
      const id = setInterval(() => {
        const player = playerRef.current;
        if (!player) return;
        if (
          typeof player.getPlayerState === "function" &&
          player.getPlayerState() === 1 // PLAYING
        ) {
          onProgressRef.current?.(player.getCurrentTime(), "tick");
        }
      }, progressIntervalMs);
      return () => clearInterval(id);
    }, [progressIntervalMs]);

    // Live UI tick — ~4Hz while playing. Separate from the persisted
    // save tick because UI consumers (live progress bar, "now at" text)
    // need a faster cadence than a 10s save would give.
    useEffect(() => {
      if (!onTimeUpdate) return;
      const id = setInterval(() => {
        const player = playerRef.current;
        if (!player) return;
        if (
          typeof player.getPlayerState === "function" &&
          player.getPlayerState() === 1
        ) {
          onTickRef.current?.(player.getCurrentTime());
        }
      }, 250);
      return () => clearInterval(id);
    }, [onTimeUpdate]);

    useEffect(() => {
      function onHide() {
        const player = playerRef.current;
        if (!player) return;
        try {
          onProgressRef.current?.(player.getCurrentTime(), "pause");
        } catch {
          /* player tore down — ignore */
        }
      }
      window.addEventListener("pagehide", onHide);
      return () => window.removeEventListener("pagehide", onHide);
    }, []);

    // Doc-level keyboard shortcuts. We bail out when the user is typing
    // — the notes editor and any other text inputs keep their behavior.
    useEffect(() => {
      if (!keyboardEnabled) return;
      function isEditingTarget(t: EventTarget | null): boolean {
        if (!(t instanceof HTMLElement)) return false;
        const tag = t.tagName;
        return (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          t.isContentEditable ||
          // The TipTap editor surface is a div with [contenteditable] on
          // its descendants — covered by isContentEditable above.
          false
        );
      }

      function onKey(e: KeyboardEvent) {
        if (isEditingTarget(e.target)) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const player = playerRef.current;
        if (!player) return;
        const k = e.key.toLowerCase();

        // Play/pause
        if (k === " " || e.key === " " || k === "k") {
          e.preventDefault();
          const state = player.getPlayerState();
          if (state === 1) {
            player.pauseVideo();
            flashHint("⏸");
          } else {
            player.playVideo();
            flashHint("▶");
          }
          return;
        }

        // Seek ±10s / ±5s
        if (k === "l" || e.key === "ArrowRight") {
          e.preventDefault();
          const delta = k === "l" ? 10 : 5;
          const t = Math.max(0, player.getCurrentTime() + delta);
          player.seekTo(t, true);
          flashHint(`+${delta}s`);
          return;
        }
        if (k === "j" || e.key === "ArrowLeft") {
          e.preventDefault();
          const delta = k === "j" ? 10 : 5;
          const t = Math.max(0, player.getCurrentTime() - delta);
          player.seekTo(t, true);
          flashHint(`−${delta}s`);
          return;
        }

        // Volume — ArrowUp/Down ±5
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const delta = e.key === "ArrowUp" ? 5 : -5;
          const v = Math.max(
            0,
            Math.min(100, (player.getVolume?.() ?? 100) + delta),
          );
          player.setVolume?.(v);
          flashHint(`🔊 ${v}%`);
          return;
        }

        // Mute
        if (k === "m") {
          e.preventDefault();
          if (player.isMuted?.()) {
            player.unMute?.();
            flashHint("🔊");
          } else {
            player.mute?.();
            flashHint("🔇");
          }
          return;
        }

        // Numeric jump to N/10 of duration
        if (/^[0-9]$/.test(k)) {
          e.preventDefault();
          const n = Number(k);
          const dur = player.getDuration?.() ?? 0;
          if (dur > 0) {
            player.seekTo((dur * n) / 10, true);
            flashHint(`${n * 10}%`);
          }
          return;
        }

        // Playback rate (>, <)
        if (k === "," && e.shiftKey === false) return; // skip frame step (no API)
        if (e.key === ">" || (k === "." && e.shiftKey)) {
          e.preventDefault();
          const cur = player.getPlaybackRate?.() ?? 1;
          const next = RATES.find((r) => r > cur) ?? RATES[RATES.length - 1]!;
          player.setPlaybackRate?.(next);
          flashHint(`${next}×`);
          return;
        }
        if (e.key === "<" || (k === "," && e.shiftKey)) {
          e.preventDefault();
          const cur = player.getPlaybackRate?.() ?? 1;
          const prev = [...RATES].reverse().find((r) => r < cur) ?? RATES[0]!;
          player.setPlaybackRate?.(prev);
          flashHint(`${prev}×`);
        }
      }
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [keyboardEnabled]);

    function handleReady(event: YouTubeEvent) {
      playerRef.current = event.target;
      if (initialSeconds > 0) {
        event.target.seekTo(initialSeconds, true);
      }
      onReadyRef.current?.(buildHandle(event.target));
    }

    function handleStateChange(event: YouTubeEvent<number>) {
      if (event.data === 0) {
        // ENDED — stop to hide the related-videos grid (PROJECT.pdf §6).
        event.target.stopVideo();
        onProgressRef.current?.(event.target.getCurrentTime(), "end");
      } else if (event.data === 2) {
        // PAUSED
        onProgressRef.current?.(event.target.getCurrentTime(), "pause");
      }
    }

    // Expose the imperative API. The forwarded ref lets parent components
    // call seekTo() — e.g., clicking a timecode in notes.
    useImperativeHandle(forwardedRef, () => buildHandle(playerRef.current), []);

    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-md bg-black">
        <YouTube
          videoId={videoId}
          className="h-full w-full"
          iframeClassName="h-full w-full"
          opts={{
            width: "100%",
            height: "100%",
            playerVars: {
              rel: 0,
              modestbranding: 1,
              iv_load_policy: 3,
              enablejsapi: 1,
              origin:
                typeof window === "undefined"
                  ? undefined
                  : window.location.origin,
            },
          }}
          onReady={handleReady}
          onStateChange={handleStateChange}
        />
        {hintVisible ? (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            aria-hidden
          >
            <span className="rounded-lg bg-black/70 px-5 py-2 text-2xl font-medium text-white shadow-lg backdrop-blur-sm">
              {hintVisible}
            </span>
          </div>
        ) : null}
      </div>
    );
  },
);

function buildHandle(player: Player | null): YouTubePlayerHandle {
  return {
    getCurrentTime: () =>
      player ? Math.max(0, player.getCurrentTime?.() ?? 0) : 0,
    getDuration: () => player?.getDuration?.() ?? 0,
    seekTo: (seconds, play = true) => {
      if (!player) return;
      player.seekTo(Math.max(0, seconds), true);
      if (play && player.getPlayerState?.() !== 1) player.playVideo?.();
    },
    play: () => player?.playVideo?.(),
    pause: () => player?.pauseVideo?.(),
    isPlaying: () => player?.getPlayerState?.() === 1,
    setPlaybackRate: (rate) => player?.setPlaybackRate?.(rate),
    getPlaybackRate: () => player?.getPlaybackRate?.() ?? 1,
    toggleMute: () => {
      if (!player) return;
      if (player.isMuted?.()) player.unMute?.();
      else player.mute?.();
    },
  };
}
