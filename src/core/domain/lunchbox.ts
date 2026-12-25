import { type Goals, type Meal, planDay } from "./goals.ts"
import { getTotals, type Pot, reachesKcal } from "./pot.ts"
import type { SavedPot } from "./potEditor.ts"

export type LunchboxMeal = Meal | "any"

/** A pot that the person saved to use again. */
export type Lunchbox = {
  id: string
  /** From `cleanName`. The person typed it, so it is never translated. */
  name: string
  meal: LunchboxMeal
  /** ISO dates. `lastUsedAt` is null until the person uses it. */
  savedAt: string
  lastUsedAt: string | null
  pot: SavedPot
}

export const MAX_NAME_LENGTH = 60

/** Without spaces at the ends. Undefined when nothing is left. */
export const cleanName = (typed: string): string | undefined => typed.trim() || undefined

type CopyOptions = {
  id: string
  now: Date
  /** Puts what marks a copy, such as " (cópia)", around the name. Only a few letters. */
  format: (name: string) => string
}

/** The same pot and meal, saved now and never used. A long name loses its end, so that what marks it fits. */
export function copyLunchbox(lunchbox: Lunchbox, { id, now, format }: CopyOptions): Lunchbox {
  // Whole characters, because an emoji has two units.
  const characters = Array.from(lunchbox.name)
  let name = format(lunchbox.name)
  while (name.length > MAX_NAME_LENGTH) {
    characters.pop()
    name = format(characters.join("").trimEnd())
  }
  return { ...lunchbox, id, name, savedAt: now.toISOString(), lastUsedAt: null }
}

/** The meal the save dialog starts with. */
export function suggestMeal(kcal: number, goals: Goals | null): Meal {
  if (!goals) return "lunch"
  const { lunch, dinner } = planDay(goals).meals
  const isOnlyDinner = lunch.kcal === 0 && dinner.kcal !== 0
  return isOnlyDinner || (kcal === dinner.kcal && kcal !== lunch.kcal) ? "dinner" : "lunch"
}

/**
 * The totals people see of a saved pot. The calories are the typed ones, or those of the foods when they
 * do not reach them.
 */
export function getShownTotals(pot: Pot): ReturnType<typeof getTotals> {
  const totals = getTotals(pot.foods)
  return reachesKcal(pot) ? { ...totals, kcal: pot.kcal } : totals
}
