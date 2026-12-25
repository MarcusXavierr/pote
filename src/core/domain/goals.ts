export type Meal = "lunch" | "dinner"

export type MealSplit =
  /** The meals that get the suggested part of the day. It holds no calories: they follow the day. */
  | { kind: "suggested"; meals: Meal | "both" }
  /** kcal. 0 means no such meal. */
  | { kind: "typed"; lunch: number; dinner: number }

export type SuggestedSplit = Extract<MealSplit, { kind: "suggested" }>

export type Macro = "protein" | "carbs" | "fat"
export type MacroGrams = Record<Macro, number>
export type MacroPreset = "balanced" | "moreProtein" | "fewerCarbs"

export type Goals = {
  /** Above 0. */
  dailyKcal: number
  split: MealSplit
  /** A preset follows the calories of the day. Typed grams are whole and stay as they are. */
  macros: { kind: "preset"; preset: MacroPreset } | ({ kind: "typed" } & MacroGrams)
  /** "suggested" follows the calories of the day. Typed grams are whole. */
  fiber: { kind: "suggested" } | { kind: "typed"; grams: number }
}

export type Grams = MacroGrams & { fiber: number }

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

// Whole percentages keep the math exact: 2100 × 30% / 4 is 157.5, which rounds up.
const PRESET_PERCENT: Record<MacroPreset, MacroGrams> = {
  balanced: { protein: 30, carbs: 45, fat: 25 },
  moreProtein: { protein: 40, carbs: 35, fat: 25 },
  fewerCarbs: { protein: 35, carbs: 25, fat: 40 },
}
const MEAL_PERCENT = 31
const FIBER_GRAMS_PER_1000_KCAL = 14
// Rounding to whole grams can take the macros up to 8.5 kcal away from the day.
const MACRO_TOLERANCE_KCAL = 10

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
export function planDay(goals: Goals): DayPlan {
  const { dailyKcal, split } = goals
  const lunch = getMealKcal("lunch", dailyKcal, split)
  const dinner = getMealKcal("dinner", dailyKcal, split)
  const left = dailyKcal - lunch - dinner

  return {
    day: getDayGrams(goals),
    meals: {
      lunch: { kcal: lunch, share: lunch / dailyKcal },
      dinner: { kcal: dinner, share: dinner / dailyKcal },
    },
    suggestions: [
      { meal: "lunch" as const, kcal: lunch },
      { meal: "dinner" as const, kcal: dinner },
    ]
      .filter(({ kcal }) => kcal !== 0)
      .map(({ meal, kcal }) => ({ meal, kcal, grams: suggestGrams(goals, kcal) })),
    leftKcal: Math.max(left, 0),
    overKcal: Math.max(-left, 0),
  }
}

/** What the goals suggest for this part of the day. Not rounded: round it when showing it. */
export function suggestGrams(goals: Omit<Goals, "split">, kcal: number): Grams {
  return scale(getDayGrams(goals), kcal / goals.dailyKcal)
}

function getMealKcal(meal: Meal, dailyKcal: number, split: MealSplit): number {
  if (split.kind === "typed") return split[meal]
  if (split.meals !== "both" && split.meals !== meal) return 0
  return Math.round((dailyKcal * MEAL_PERCENT) / 1000) * 10
}

/** What to eat in the whole day, in whole grams. */
export function getDayGrams({ dailyKcal, macros, fiber }: Omit<Goals, "split">): Grams {
  const fiberGrams =
    fiber.kind === "typed"
      ? fiber.grams
      : Math.round((dailyKcal * FIBER_GRAMS_PER_1000_KCAL) / 1000)
  if (macros.kind === "typed") {
    return { protein: macros.protein, carbs: macros.carbs, fat: macros.fat, fiber: fiberGrams }
  }

  const percent = PRESET_PERCENT[macros.preset]
  const toGrams = (macro: Macro) =>
    Math.round((dailyKcal * percent[macro]) / (100 * KCAL_PER_GRAM[macro]))
  return {
    protein: toGrams("protein"),
    carbs: toGrams("carbs"),
    fat: toGrams("fat"),
    fiber: fiberGrams,
  }
}

/** Grams of protein for each kcal of the day, not rounded. */
export function getProteinPerKcal({ dailyKcal, macros }: Pick<Goals, "dailyKcal" | "macros">) {
  if (macros.kind === "typed") return macros.protein / dailyKcal
  return PRESET_PERCENT[macros.preset].protein / (100 * KCAL_PER_GRAM.protein)
}

export const getMacroKcal = (macro: Macro, grams: number) => grams * KCAL_PER_GRAM[macro]

const getTotalKcal = ({ protein, carbs, fat }: MacroGrams) =>
  getMacroKcal("protein", protein) + getMacroKcal("carbs", carbs) + getMacroKcal("fat", fat)

/** The part of each macro in the calories of the three, from 0 to 1. All 0 when they have none. */
export function getMacroShares(grams: MacroGrams): Record<Macro, number> {
  const totalKcal = getTotalKcal(grams)
  const getShare = (macro: Macro) =>
    totalKcal === 0 ? 0 : getMacroKcal(macro, grams[macro]) / totalKcal
  return { protein: getShare("protein"), carbs: getShare("carbs"), fat: getShare("fat") }
}

export type MacroGap = {
  totalKcal: number
  /** Positive when the macros pass the day. */
  diffKcal: number
}

/** Undefined when the macros add up to the day, or so close that rounding explains the difference. */
export function findMacroGap(grams: MacroGrams, dailyKcal: number): MacroGap | undefined {
  const totalKcal = getTotalKcal(grams)
  const diffKcal = totalKcal - dailyKcal
  return Math.abs(diffKcal) > MACRO_TOLERANCE_KCAL ? { totalKcal, diffKcal } : undefined
}

/** Scales the three by the same factor to add up to the day, in whole grams. One must be above 0. */
export function fitMacros(grams: MacroGrams, dailyKcal: number): MacroGrams {
  const factor = dailyKcal / getTotalKcal(grams)
  return {
    protein: Math.round(grams.protein * factor),
    carbs: Math.round(grams.carbs * factor),
    fat: Math.round(grams.fat * factor),
  }
}

const scale = ({ protein, carbs, fat, fiber }: Grams, factor: number): Grams => ({
  protein: protein * factor,
  carbs: carbs * factor,
  fat: fat * factor,
  fiber: fiber * factor,
})
