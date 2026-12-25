import { z } from "zod"
import {
  type DayPlan,
  DEFAULT_GOALS,
  findMacroGap,
  fitMacros,
  followSuggestion,
  getDayGrams,
  getMacroKcal,
  getMacroShares,
  type Goals,
  type Grams,
  type Macro,
  type MacroGap,
  type MacroGrams,
  type MacroPreset,
  type Meal,
  planDay,
  type SuggestedSplit,
} from "../../core/domain/goals"
import { parseNumber } from "../../core/domain/numbers"
import { getLocale } from "../../paraglide/runtime.js"
import { formatWhole } from "../formatWhole"

export type FieldName = "day" | Meal | Macro | "fiber"

type TypedSplit = { kind: "typed" } & Record<Meal, string>
type TypedMacros = { kind: "typed" } & Record<Macro, string>

/** What the person has typed, before it is known to be valid. */
export type FormState = {
  day: string
  split: SuggestedSplit | TypedSplit
  macros: { kind: "preset"; preset: MacroPreset } | TypedMacros
  /** An empty text already counts as the recommendation. */
  fiber: { kind: "suggested" } | { kind: "typed"; text: string }
  /** The meals and the macros fall back to it when one of them is typed while the day is invalid. */
  lastValidDay: number
  /** The fields the person left, or tried to save, since typing in them. Only these show errors. */
  left: readonly FieldName[]
}

type FieldReading = {
  text: string
  /** Whole kcal or grams, or undefined while there is no valid number. */
  value: number | undefined
  showsError: boolean
}

export type FormReading = {
  fields: Record<FieldName, FieldReading>
  /** In the order of the screen. */
  firstInvalid: FieldName | undefined
  /** Undefined while any field is invalid. */
  goals: Goals | undefined
  /** Undefined while the day or a meal is invalid. */
  calories: Pick<DayPlan, "meals" | "leftKcal" | "overKcal"> | undefined
  /** One per meal not at 0, lunch first. A number is undefined while a field it needs is invalid. */
  suggestions: {
    meal: Meal
    kcal: number | undefined
    grams: Record<keyof Grams, number | undefined>
  }[]
  macros: Record<Macro, { kcal: number | undefined; share: number | undefined }> & {
    /** Also undefined while a macro or the day is invalid. */
    gap: MacroGap | undefined
  }
}

/** The props that a `Field` takes from the form. The label, the unit and the note are up to its card. */
export type BindField = (name: FieldName) => {
  name: string
  value: string
  error: string | undefined
  autoComplete: string
  onChange: (text: string) => void
  onBlur: () => void
}

const FIELDS = ["day", "lunch", "dinner", "protein", "carbs", "fat", "fiber"] as const
const MEALS = ["lunch", "dinner"] as const

// Negative numbers are refused before rounding. `abs` only turns -0 into 0.
const amountSchema = z
  .number()
  .nonnegative()
  .transform((amount) => Math.round(Math.abs(amount)))
const daySchema = amountSchema.pipe(z.number().positive())

const readDay = (text: string) => daySchema.safeParse(parseNumber(text, getLocale())).data
const readAmount = (text: string) => amountSchema.safeParse(parseNumber(text, getLocale())).data
const isBlank = (text: string) => text.trim() === ""
const readMeal = (text: string) => (isBlank(text) ? 0 : readAmount(text))

export function startForm({ dailyKcal, split, macros, fiber }: Goals): FormState {
  return {
    day: formatWhole(dailyKcal),
    split: split.kind === "suggested" ? split : writeMeals(split),
    macros: macros.kind === "preset" ? macros : writeMacros(macros),
    fiber: fiber.kind === "suggested" ? fiber : { kind: "typed", text: formatWhole(fiber.grams) },
    lastValidDay: dailyKcal,
    left: [],
  }
}

const writeMeals = ({ lunch, dinner }: Record<Meal, number>): TypedSplit => ({
  kind: "typed",
  lunch: formatWhole(lunch),
  dinner: formatWhole(dinner),
})

const writeMacros = ({ protein, carbs, fat }: MacroGrams): TypedMacros => ({
  kind: "typed",
  protein: formatWhole(protein),
  carbs: formatWhole(carbs),
  fat: formatWhole(fat),
})

export function readForm(state: FormState): FormReading {
  const fields = readFields(state)
  return {
    fields,
    firstInvalid: FIELDS.find((name) => fields[name].value === undefined),
    goals: getGoals(state, fields),
    ...planValidFields(fields),
    macros: readMacros(fields),
  }
}

type Fields = FormReading["fields"]

function readFields(state: FormState): Fields {
  const day = readDay(state.day)
  const meals = toTypedSplit(state)
  const macros = toTypedMacros(state)

  const read = (name: FieldName, text: string, value: number | undefined): FieldReading => {
    // Without a day there is nothing to follow. The error is the day's.
    if (day === undefined && followsDay(state, name)) {
      return { text: "", value: undefined, showsError: false }
    }
    return { text, value, showsError: value === undefined && state.left.includes(name) }
  }

  const recommendedFiber = getDayGrams({ ...DEFAULT_GOALS, dailyKcal: getFollowedDay(state) }).fiber
  const fiberText = state.fiber.kind === "typed" ? state.fiber.text : formatWhole(recommendedFiber)

  return {
    day: read("day", state.day, day),
    lunch: read("lunch", meals.lunch, readMeal(meals.lunch)),
    dinner: read("dinner", meals.dinner, readMeal(meals.dinner)),
    protein: read("protein", macros.protein, readAmount(macros.protein)),
    carbs: read("carbs", macros.carbs, readAmount(macros.carbs)),
    fat: read("fat", macros.fat, readAmount(macros.fat)),
    fiber: read("fiber", fiberText, isBlank(fiberText) ? recommendedFiber : readAmount(fiberText)),
  }
}

/** Whether the number of the field comes from the calories of the day, and not from the person. */
function followsDay({ split, macros, fiber }: FormState, field: FieldName): boolean {
  switch (field) {
    case "day":
      return false
    case "lunch":
    case "dinner":
      return split.kind === "suggested" && (split.meals === "both" || split.meals === field)
    case "protein":
    case "carbs":
    case "fat":
      return macros.kind === "preset"
    case "fiber":
      return fiber.kind === "suggested" || isBlank(fiber.text)
  }
}

const getFollowedDay = (state: FormState) => readDay(state.day) ?? state.lastValidDay

/** Both meals as text, with the numbers they are showing. */
function toTypedSplit(state: FormState): TypedSplit {
  const { split } = state
  if (split.kind === "typed") return split
  const { lunch, dinner } = planDay({
    ...DEFAULT_GOALS,
    dailyKcal: getFollowedDay(state),
    split,
  }).meals
  return writeMeals({ lunch: lunch.kcal, dinner: dinner.kcal })
}

/** The three macros as text, with the numbers they are showing. */
function toTypedMacros(state: FormState): TypedMacros {
  const { macros } = state
  if (macros.kind === "typed") return macros
  return writeMacros(getDayGrams({ ...DEFAULT_GOALS, dailyKcal: getFollowedDay(state), macros }))
}

function getValidMacros({ protein, carbs, fat }: Fields): MacroGrams | undefined {
  if (protein.value === undefined || carbs.value === undefined || fat.value === undefined) {
    return undefined
  }
  return { protein: protein.value, carbs: carbs.value, fat: fat.value }
}

function getGoals(state: FormState, fields: Fields): Goals | undefined {
  const dailyKcal = fields.day.value
  const lunch = fields.lunch.value
  const dinner = fields.dinner.value
  const macros = getValidMacros(fields)
  const grams = fields.fiber.value
  if (dailyKcal === undefined || lunch === undefined || dinner === undefined) return undefined
  if (!macros || grams === undefined) return undefined

  return {
    dailyKcal,
    split: state.split.kind === "suggested" ? state.split : { kind: "typed", lunch, dinner },
    macros: state.macros.kind === "preset" ? state.macros : { kind: "typed", ...macros },
    fiber: followsDay(state, "fiber") ? { kind: "suggested" } : { kind: "typed", grams },
  }
}

/** What the valid fields are enough to know, so that one invalid field does not empty the page. */
function planValidFields(fields: Fields): Pick<FormReading, "calories" | "suggestions"> {
  const { day, lunch, dinner, protein, carbs, fat, fiber } = fields
  // An invalid field enters as 0, and nothing that depends on it leaves this function.
  const plan =
    day.value === undefined
      ? undefined
      : planDay({
          dailyKcal: day.value,
          split: { kind: "typed", lunch: lunch.value ?? 0, dinner: dinner.value ?? 0 },
          macros: {
            kind: "typed",
            protein: protein.value ?? 0,
            carbs: carbs.value ?? 0,
            fat: fat.value ?? 0,
          },
          fiber: { kind: "typed", grams: fiber.value ?? 0 },
        })

  return {
    calories: lunch.value === undefined || dinner.value === undefined ? undefined : plan,
    suggestions: MEALS.filter((meal) => fields[meal].value !== 0).map((meal) => {
      // An invalid meal is not in the plan, because it entered as 0.
      const planned = plan?.suggestions.find((suggestion) => suggestion.meal === meal)
      const getGrams = (name: keyof Grams) =>
        fields[name].value === undefined ? undefined : planned?.grams[name]
      return {
        meal,
        kcal: fields[meal].value,
        grams: {
          protein: getGrams("protein"),
          carbs: getGrams("carbs"),
          fat: getGrams("fat"),
          fiber: getGrams("fiber"),
        },
      }
    }),
  }
}

function readMacros(fields: Fields): FormReading["macros"] {
  const day = fields.day.value
  const grams = getValidMacros(fields)
  const shares = grams && getMacroShares(grams)
  const readMacro = (macro: Macro) => {
    const { value } = fields[macro]
    return {
      kcal: value === undefined ? undefined : getMacroKcal(macro, value),
      share: shares?.[macro],
    }
  }
  return {
    protein: readMacro("protein"),
    carbs: readMacro("carbs"),
    fat: readMacro("fat"),
    gap: grams && day !== undefined ? findMacroGap(grams, day) : undefined,
  }
}

export function typeInField(state: FormState, field: FieldName, text: string): FormState {
  const left = state.left.filter((name) => name !== field)
  switch (field) {
    case "day":
      return { ...state, left, day: text }
    case "lunch":
    case "dinner":
      return { ...state, left, split: { ...toTypedSplit(state), [field]: text } }
    case "protein":
    case "carbs":
    case "fat":
      return { ...state, left, macros: { ...toTypedMacros(state), [field]: text } }
    case "fiber":
      return { ...state, left, fiber: { kind: "typed", text } }
  }
}

/** Writes a valid number in the format of the language, and lets an invalid one show its error. */
export function leaveField(state: FormState, field: FieldName): FormState {
  if (field === "fiber" && followsDay(state, field)) {
    return { ...state, fiber: { kind: "suggested" } }
  }
  const { text, value } = readFields(state)[field]
  if (value === undefined) {
    return followsDay(state, field) ? state : { ...state, left: [...state.left, field] }
  }
  const written = formatWhole(value)
  if (field === "day") return { ...state, day: written, lastValidDay: value }
  // Writing a number that nobody typed would make it stop following the day.
  return written === text ? state : typeInField(state, field, written)
}

export const leaveEveryField = (state: FormState): FormState => FIELDS.reduce(leaveField, state)

/** Makes the meals follow the day again. A meal at 0 stays at 0, unless both are. */
export function suggestSplit(state: FormState): FormState {
  const { split } = state
  if (split.kind === "suggested") return state
  const has = { lunch: readMeal(split.lunch) !== 0, dinner: readMeal(split.dinner) !== 0 }
  return { ...state, split: followSuggestion(has) }
}

/** Makes the macros follow the day, in the parts of this option. */
export const choosePreset = (state: FormState, preset: MacroPreset): FormState => ({
  ...state,
  macros: { kind: "preset", preset },
})

/** Fits the macros to the day. Without a gap, or with nothing to scale, it changes nothing. */
export function adjustMacros(state: FormState): FormState {
  const fields = readFields(state)
  const grams = getValidMacros(fields)
  const { gap } = readMacros(fields)
  if (!grams || !gap || gap.totalKcal === 0) return state
  return { ...state, macros: writeMacros(fitMacros(grams, gap.totalKcal - gap.diffKcal)) }
}
