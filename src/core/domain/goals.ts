export type Meal = "lunch" | "dinner"

export type MealSplit =
  /** The meals that get the suggested part of the day. It holds no calories: they follow the day. */
  | { kind: "suggested"; meals: Meal | "both" }
  /** kcal. 0 means no such meal. */
  | { kind: "typed"; lunch: number; dinner: number }

export type SuggestedSplit = Extract<MealSplit, { kind: "suggested" }>

export type Goals = {
  /** Above 0. */
  dailyKcal: number
  split: MealSplit
  macros: { kind: "preset"; preset: "balanced" }
  /** "suggested" follows the calories of the day. */
  fiber: { kind: "suggested" }
}

type Grams = { protein: number; carbs: number; fat: number; fiber: number }

export type MealSuggestion = {
  meal: Meal
  kcal: number
  /** Not rounded: round them when showing them. */
  grams: Grams
}

export type DayPlan = {
  /** Whole grams. */
  day: Grams
  /** `share` is the part of the day, from 0 to 1. It passes 1 when the meal is bigger than the day. */
  meals: Record<Meal, { kcal: number; share: number }>
  /** One per meal above 0, lunch first. */
  suggestions: MealSuggestion[]
  /** What the meals leave of the day, never below 0. */
  leftKcal: number
  /** How much the meals pass the day, never below 0. */
  overKcal: number
}

const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 }

// Whole percentages keep the math exact: 2,100 × 30% / 4 is 157.5, which rounds up.
const PRESET_PERCENT = { balanced: { protein: 30, carbs: 45, fat: 25 } }
const MEAL_PERCENT = 31
const FIBER_GRAMS_PER_1000_KCAL = 14

export const DEFAULT_GOALS: Goals = {
  dailyKcal: 2100,
  split: { kind: "suggested", meals: "both" },
  macros: { kind: "preset", preset: "balanced" },
  fiber: { kind: "suggested" },
}

/** The split that follows the suggestion for the meals the person has, or for both if they have none. */
export function followSuggestion(has: Record<Meal, boolean>): SuggestedSplit {
  if (has.lunch === has.dinner) return { kind: "suggested", meals: "both" }
  return { kind: "suggested", meals: has.lunch ? "lunch" : "dinner" }
}

/** Everything the screens show about a day with these goals. */
export function planDay({ dailyKcal, split, macros }: Goals): DayPlan {
  const day = getDayGrams(dailyKcal, PRESET_PERCENT[macros.preset])
  const lunch = getMealKcal("lunch", dailyKcal, split)
  const dinner = getMealKcal("dinner", dailyKcal, split)
  const left = dailyKcal - lunch - dinner

  return {
    day,
    meals: {
      lunch: { kcal: lunch, share: lunch / dailyKcal },
      dinner: { kcal: dinner, share: dinner / dailyKcal },
    },
    suggestions: [
      { meal: "lunch" as const, kcal: lunch },
      { meal: "dinner" as const, kcal: dinner },
    ]
      .filter(({ kcal }) => kcal !== 0)
      .map(({ meal, kcal }) => ({ meal, kcal, grams: scale(day, kcal / dailyKcal) })),
    leftKcal: Math.max(left, 0),
    overKcal: Math.max(-left, 0),
  }
}

function getMealKcal(meal: Meal, dailyKcal: number, split: MealSplit): number {
  if (split.kind === "typed") return split[meal]
  if (split.meals !== "both" && split.meals !== meal) return 0
  return Math.round((dailyKcal * MEAL_PERCENT) / 1000) * 10
}

function getDayGrams(dailyKcal: number, percent: Omit<Grams, "fiber">): Grams {
  const toGrams = (macro: keyof typeof percent) =>
    Math.round((dailyKcal * percent[macro]) / (100 * KCAL_PER_GRAM[macro]))

  return {
    protein: toGrams("protein"),
    carbs: toGrams("carbs"),
    fat: toGrams("fat"),
    fiber: Math.round((dailyKcal * FIBER_GRAMS_PER_1000_KCAL) / 1000),
  }
}

const scale = ({ protein, carbs, fat, fiber }: Grams, factor: number): Grams => ({
  protein: protein * factor,
  carbs: carbs * factor,
  fat: fat * factor,
  fiber: fiber * factor,
})
