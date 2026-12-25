export type Age =
  | { unit: "today" | "yesterday" | "lastWeek" }
  | { unit: "days" | "weeks" | "months" | "years"; count: number }

const DAY_MS = 24 * 60 * 60 * 1000

/** How long ago a date was, in days of the calendar of the person. One in the future is today. */
export function getAge(iso: string, now: Date): Age {
  // Rounded, because the day of a change to daylight saving time has 23 or 25 hours.
  const days = Math.round((getMidnight(now) - getMidnight(new Date(iso))) / DAY_MS)
  if (days < 1) return { unit: "today" }
  if (days === 1) return { unit: "yesterday" }
  if (days < 7) return { unit: "days", count: days }
  if (days < 14) return { unit: "lastWeek" }
  if (days < 30) return { unit: "weeks", count: Math.floor(days / 7) }
  if (days < 365) return { unit: "months", count: Math.floor(days / 30) }
  return { unit: "years", count: Math.floor(days / 365) }
}

const getMidnight = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
