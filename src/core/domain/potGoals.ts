import type { Food } from "./food.ts"
import { DEFAULT_GOALS, type Goals, type Grams, planDay, suggestGrams } from "./goals.ts"
import { addFood, getTotals, PORTIONS, type Pot } from "./pot.ts"

/** Where the marker is in every bar, from 0 to 1. */
export const MARKER_PLACE = 2 / 3

/** "Azeite de oliva extra virgem". */
const OIL_ID = "taco:260"
/** The part of the suggested fat below which the person may have forgotten the oil. */
const LITTLE_FAT = 1 / 2

type NutrientBar = {
  /** Not rounded: round it when showing it. */
  goal: number
  /** From 0 to 1. */
  filled: number
}

export type PotComparison = {
  /** The calories of the goals. Undefined when the pot already has the only suggested value, or with no meal. */
  kcal?:
    | { kind: "one"; kcal: number }
    | { kind: "perMeal"; lunch: number; dinner: number }
    /** Nobody saved goals, so these are the default ones. */
    | { kind: "default"; dailyKcal: number }
  /** Undefined for a nutrient whose suggestion rounds to 0 g. */
  bars: Record<keyof Grams, NutrientBar | undefined>
  /** Undefined when there is nothing to say about the oil used in cooking. */
  oil?:
    /** Whether the person used it, with the whole grams it would get. */
    | { kind: "ask"; food: Food; grams: number }
    /** That same oil is in the pot, with these whole grams. */
    | { kind: "counted"; grams: number }
}

/**
 * What the screen shows about the goals next to a pot. `saved` is null when the person has no goals: the pot is then
 * next to the default ones, and `kcal` says so. `catalog` has the foods by id.
 */
export function compareWithGoals(
  pot: Pot,
  saved: Goals | null,
  catalog: ReadonlyMap<string, Food>
): PotComparison {
  const goals = saved ?? DEFAULT_GOALS
  const totals = getTotals(pot.foods)
  const suggested = suggestGrams(goals, pot.kcal)
  const compare = (nutrient: keyof Grams): NutrientBar | undefined => {
    const goal = suggested[nutrient]
    if (Math.round(goal) === 0) return undefined
    return { goal, filled: Math.min((totals[nutrient] / goal) * MARKER_PLACE, 1) }
  }

  return {
    kcal: saved
      ? getKcalToMention(pot.kcal, saved)
      : { kind: "default", dailyKcal: goals.dailyKcal },
    bars: {
      protein: compare("protein"),
      carbs: compare("carbs"),
      fat: compare("fat"),
      fiber: compare("fiber"),
    },
    oil:
      countOil(pot) ??
      (totals.fat < suggested.fat * LITTLE_FAT ? findOil(pot, catalog) : undefined),
  }
}

function getKcalToMention(potKcal: number, goals: Goals): PotComparison["kcal"] {
  const { meals } = planDay(goals)
  const [lunch, dinner] = [meals.lunch.kcal, meals.dinner.kcal]
  if (lunch !== 0 && dinner !== 0 && lunch !== dinner) return { kind: "perMeal", lunch, dinner }
  // One of them is 0, or both are the same.
  const kcal = Math.max(lunch, dinner)
  return kcal === 0 || kcal === potKcal ? undefined : { kind: "one", kcal }
}

const getOilGrams = ({ foods }: Pot) =>
  getTotals(foods.filter(({ food }) => food.id === OIL_ID)).grams

/** Undefined at 0 g, as the list shows it. */
function countOil(pot: Pot): PotComparison["oil"] {
  const grams = getOilGrams(pot)
  return grams === 0 ? undefined : { kind: "counted", grams }
}

/** Undefined when the person already counted a cooking fat, or when the pot would not give it a whole portion. */
function findOil(pot: Pot, catalog: ReadonlyMap<string, Food>): PotComparison["oil"] {
  const food = catalog.get(OIL_ID)
  const hasCookingFat = pot.foods.some((item) => catalog.get(item.food.id)?.isCookingFat)
  if (!food || pot.foods.length === 0 || hasCookingFat) return undefined
  const grams = getOilGrams(addFood(pot, food))
  return grams === PORTIONS[food.group] ? { kind: "ask", food, grams } : undefined
}
