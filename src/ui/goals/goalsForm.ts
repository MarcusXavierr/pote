import { z } from "zod"
import {
  followSuggestion,
  type Goals,
  type Meal,
  type MealSplit,
  planDay,
  type SuggestedSplit,
} from "../../core/domain/goals"
import { parseNumber } from "../../core/domain/numbers"
import { getLocale } from "../../paraglide/runtime.js"
import { formatWhole } from "../formatWhole"

export type FieldName = "day" | Meal

/** What the person has typed, before it is known to be valid. */
export type FormState = Pick<Goals, "macros" | "fiber"> & {
  day: string
  split: SuggestedSplit | { kind: "typed"; lunch: string; dinner: string }
  /** The meals fall back to it when one of them is typed while the day is invalid. */
  lastValidDay: number
  /** The fields the person left, or tried to save, since typing in them. Only these show errors. */
  left: readonly FieldName[]
}

type FieldReading = {
  text: string
  /** Whole kcal, or undefined while there is no valid number. */
  kcal: number | undefined
  showsError: boolean
}

export type FormReading = {
  fields: Record<FieldName, FieldReading>
  /** In the order of the screen. */
  firstInvalid: FieldName | undefined
  /** Undefined while any field is invalid. */
  goals: Goals | undefined
}

const FIELDS = ["day", "lunch", "dinner"] as const

// Negative numbers are refused before rounding. `abs` only turns -0 into 0.
const mealSchema = z
  .number()
  .nonnegative()
  .transform((kcal) => Math.round(Math.abs(kcal)))
const daySchema = mealSchema.pipe(z.number().positive())

const readDay = (text: string) => daySchema.safeParse(parseNumber(text, getLocale())).data

const readMeal = (text: string) =>
  text.trim() === "" ? 0 : mealSchema.safeParse(parseNumber(text, getLocale())).data

export function startForm({ dailyKcal, split, macros, fiber }: Goals): FormState {
  return {
    day: formatWhole(dailyKcal),
    split:
      split.kind === "suggested"
        ? split
        : { kind: "typed", lunch: formatWhole(split.lunch), dinner: formatWhole(split.dinner) },
    macros,
    fiber,
    lastValidDay: dailyKcal,
    left: [],
  }
}

export function readForm(state: FormState): FormReading {
  const day = readDay(state.day)
  const fields = {
    day: {
      text: state.day,
      kcal: day,
      showsError: day === undefined && state.left.includes("day"),
    },
    lunch: readMealField(state, "lunch", day),
    dinner: readMealField(state, "dinner", day),
  }
  const firstInvalid = FIELDS.find((name) => fields[name].kcal === undefined)
  const lunch = fields.lunch.kcal
  const dinner = fields.dinner.kcal
  if (day === undefined || lunch === undefined || dinner === undefined) {
    return { fields, firstInvalid, goals: undefined }
  }

  const split: MealSplit =
    state.split.kind === "suggested" ? state.split : { kind: "typed", lunch, dinner }
  const { macros, fiber } = state
  return { fields, firstInvalid, goals: { dailyKcal: day, split, macros, fiber } }
}

function readMealField(state: FormState, meal: Meal, day: number | undefined): FieldReading {
  if (state.split.kind === "typed") {
    const text = state.split[meal]
    const kcal = readMeal(text)
    return { text, kcal, showsError: kcal === undefined && state.left.includes(meal) }
  }
  const followsDay = state.split.meals === "both" || state.split.meals === meal
  if (day === undefined && followsDay) return { text: "", kcal: undefined, showsError: false }
  const kcal = getSuggestedKcal(state, state.split, meal)
  return { text: formatWhole(kcal), kcal, showsError: false }
}

function getSuggestedKcal(state: FormState, split: SuggestedSplit, meal: Meal) {
  const { macros, fiber, lastValidDay } = state
  const dailyKcal = readDay(state.day) ?? lastValidDay
  return planDay({ dailyKcal, split, macros, fiber }).meals[meal].kcal
}

export function typeInField(state: FormState, field: FieldName, text: string): FormState {
  const left = state.left.filter((name) => name !== field)
  if (field === "day") return { ...state, left, day: text }
  return { ...state, left, split: { ...toTypedSplit(state), [field]: text } }
}

/** Both meals as text, with the numbers they are showing. */
function toTypedSplit(state: FormState) {
  const { split } = state
  if (split.kind === "typed") return split
  return {
    kind: "typed" as const,
    lunch: formatWhole(getSuggestedKcal(state, split, "lunch")),
    dinner: formatWhole(getSuggestedKcal(state, split, "dinner")),
  }
}

/** Writes a valid number in the format of the language, and lets an invalid one show its error. */
export function leaveField(state: FormState, field: FieldName): FormState {
  const left = [...state.left, field]
  if (field === "day") {
    const day = readDay(state.day)
    return day === undefined
      ? { ...state, left }
      : { ...state, left, day: formatWhole(day), lastValidDay: day }
  }
  if (state.split.kind === "suggested") return state
  const kcal = readMeal(state.split[field])
  return kcal === undefined
    ? { ...state, left }
    : { ...state, left, split: { ...state.split, [field]: formatWhole(kcal) } }
}

export const leaveEveryField = (state: FormState): FormState => FIELDS.reduce(leaveField, state)

/** Makes the meals follow the day again. A meal at 0 stays at 0, unless both are. */
export function suggestSplit(state: FormState): FormState {
  const { split } = state
  if (split.kind === "suggested") return state
  const has = { lunch: readMeal(split.lunch) !== 0, dinner: readMeal(split.dinner) !== 0 }
  return { ...state, split: followSuggestion(has) }
}
