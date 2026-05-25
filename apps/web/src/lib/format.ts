export { formatSeconds } from "@kubertube/core/format";

/**
 * Human-readable "time ago" for a past Date. Uses
 * `Intl.RelativeTimeFormat` so the output respects the browser locale
 * (no extra deps). Returns `"just now"` for deltas under a minute.
 */
export function formatRelative(
  date: Date | string,
  locale: string | undefined = undefined,
): string {
  const target = date instanceof Date ? date : new Date(date);
  const diffMs = target.getTime() - Date.now();
  const absSec = Math.abs(diffMs) / 1000;
  if (absSec < 45) return "just now";

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 60 * 60 * 24 * 365],
    ["month", 60 * 60 * 24 * 30],
    ["week", 60 * 60 * 24 * 7],
    ["day", 60 * 60 * 24],
    ["hour", 60 * 60],
    ["minute", 60],
    ["second", 1],
  ];
  for (const [unit, secs] of units) {
    if (absSec >= secs || unit === "second") {
      const value = Math.round(diffMs / 1000 / secs);
      return rtf.format(value, unit);
    }
  }
  return rtf.format(0, "second");
}

/**
 * Greeting tied to local clock — used on the dashboard hero so the
 * page feels addressed to the user rather than a generic shell.
 * Hours: 5–11 morning, 12–17 afternoon, 18–22 evening, else night.
 */
export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return "Доброе утро";
  if (hour >= 12 && hour < 18) return "Добрый день";
  if (hour >= 18 && hour < 23) return "Добрый вечер";
  return "Доброй ночи";
}

/**
 * Best-effort display name from the bootstrap user — falls back to
 * the local part of the email if `name` is empty, so the dashboard
 * never says "Hi, null".
 */
export function displayNameOf(user: {
  name: string | null;
  email: string;
}): string {
  const trimmed = user.name?.trim();
  if (trimmed) return trimmed;
  const at = user.email.indexOf("@");
  return at > 0 ? user.email.slice(0, at) : user.email;
}
