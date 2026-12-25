import type { Meal } from "./goals.ts"
import type { Lunchbox } from "./lunchbox.ts"
import { toWords } from "./words.ts"

export type MealFilter = "all" | Meal

/** The most recent first: by the last use or, when it was never used, by when it was saved. */
export const sortLunchboxes = (lunchboxes: readonly Lunchbox[]): Lunchbox[] =>
  lunchboxes.toSorted((a, b) => getLastMoment(b) - getLastMoment(a))

const getLastMoment = ({ lastUsedAt, savedAt }: Lunchbox) => Date.parse(lastUsedAt ?? savedAt)

/**
 * Whether the name has every typed word, in any order and in any part of it. A lunchbox for any meal is in every
 * filter.
 */
export function matchesSearch(
  { name, meal }: Pick<Lunchbox, "name" | "meal">,
  search: { text: string; meal: MealFilter }
): boolean {
  if (search.meal !== "all" && meal !== "any" && meal !== search.meal) return false
  const words = toWords(name)
  return toWords(search.text).every((typed) => words.some((word) => word.includes(typed)))
}
