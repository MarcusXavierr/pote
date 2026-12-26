import type { Food, FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, getProteinPerKcal, type Goals, planDay } from "./goals.ts"

/** The name stays out, because it depends on the language. */
export type Ingredient = Pick<Food, "id" | "group" | "per100g">

export type PotFood = {
  food: Ingredient
  /** Exact. The person sees and weighs `Math.round(grams)`. */
  grams: number
  /** Only the person changes the grams of a locked food. */
  locked: boolean
  /** The person took it away from the automatic division. */
  moved: boolean
  /**
   * What decides its part. For a fixed portion, the grams it has when it neither shrinks nor grows.
   * For the others, the last grams above 0, or 0 when the person typed 0.
   */
  base: number
}

/** A food with its grams, whoever chose them. */
export type Weighed = Pick<PotFood, "food" | "grams">

export type Pot = {
  /** Whole and above 0. Only the person changes it. */
  kcal: number
  /** From the goals the pot started with, so that new goals leave a pot with food alone. */
  proteinPerKcal: number
  /** Newest first, no repeated id. */
  foods: readonly PotFood[]
}

export type PotProblem =
  /**
   * The food got the most that fits, and the other unlocked ones went to 0 g. The pot is the same
   * when no other food could adjust.
   */
  | "tooMuch"
  /** Nothing changed: the person typed 0 for the last food with grams. */
  | "lastFood"
  /** Nothing changed: no other food can take the calories. */
  | "nothingAdjusts"
  /** Nothing changed: the locked foods already have more calories than that. */
  | "belowLocked"

export type PotChange = { pot: Pot; problem?: PotProblem }

/** The grams of a fixed portion. The main foods share the calories that the portions leave. */
export const PORTIONS = {
  protein: "main",
  dish: "main",
  starch: "main",
  beans: "main",
  vegetable: 80,
  fat: 10,
  sauce: 15,
  nuts: 15,
  cheese: 30,
  sweet: 20,
  fruit: 100,
  drink: 200,
} as const satisfies Record<FoodGroup, number | "main">
const ALL_VEGETABLES_GRAMS = 240
const STARCH_PARTS = 3
const BEANS_PARTS = 1
const MIN_PROTEIN_SHARE = 0.2
const MAX_PROTEIN_SHARE = 0.75
const START_KCAL = 650

/** An empty pot for the first meal of these goals. */
export function startPot(goals: Goals | null): Pot {
  const used = goals ?? DEFAULT_GOALS
  return {
    kcal: planDay(used).suggestions[0]?.kcal ?? START_KCAL,
    proteinPerKcal: getProteinPerKcal(used),
    foods: [],
  }
}

/** The food must not be in the pot yet. */
export function addFood(pot: Pot, food: Ingredient): Pot {
  return divide({ ...pot, foods: [enter(food), ...pot.foods] }, food.id)
}

/** The automatic division of these foods, as if the person had only added them. They replace those of the pot. */
export const divideFoods = (pot: Pot, foods: readonly Ingredient[]): Pot =>
  divide({ ...pot, foods: foods.map(enter) })

const enter = (food: Ingredient): PotFood => ({
  food,
  grams: 0,
  locked: false,
  moved: false,
  base: 0,
})

export function removeFood(pot: Pot, id: string): Pot {
  return divide({ ...pot, foods: pot.foods.filter(({ food }) => food.id !== id) })
}

/** It changes grams only when the pot does not reach its calories: an unlocked food takes the rest. */
export function toggleLock(pot: Pot, id: string): Pot {
  const foods = pot.foods.map((item) =>
    item.food.id === id ? { ...item, locked: !item.locked } : item
  )
  return reachesKcal(pot) ? { ...pot, foods } : divide({ ...pot, foods })
}

/** `kcal` is whole and above 0. */
export function changeKcal(pot: Pot, kcal: number): PotChange {
  if (kcal === pot.kcal) return { pot }
  // Exact grams: the rounded ones of a pot of 560 kcal can add up to 561, and 560 must still work.
  const lockedKcal = sum(pot.foods.filter(({ locked }) => locked).map(getKcal))
  if (Math.round(lockedKcal) > kcal) return { pot, problem: "belowLocked" }
  return { pot: divide({ ...pot, kcal }) }
}

/** `grams` is whole, 0 or more. The other unlocked foods take the rest, so the calories stay. */
export function changeGrams(pot: Pot, id: string, grams: number): PotChange {
  const item = findFood(pot, id)
  if (!item || grams === Math.round(item.grams)) return { pot }
  const others = pot.foods.filter((other) => other !== item)
  const { min, max } = getGramsRange(pot, id)
  if (grams < min) {
    const isLast = grams === 0 && others.every((other) => Math.round(other.grams) === 0)
    return { pot, problem: isLast ? "lastFood" : "nothingAdjusts" }
  }
  if (min === max) return { pot, problem: "tooMuch" }
  if (!hasKcal(item)) return { pot: replaceFood(pot, { ...item, grams, base: grams, moved: true }) }

  const room = getRoom(pot, others)
  const fitting = Math.min(grams, room / getKcalPerGram(item))
  const rest = Math.max(room - grams * getKcalPerGram(item), 0)
  // With only fixed portions the others grow, and its base is the portion that would grow to this.
  const grows = !isMain(item) && !hasMainPart(others)
  const growth = grows ? getPortionFactor(others, rest) : 1
  const changed = { ...item, grams: fitting, base: fitting / (growth || 1), moved: true }
  const held = replaceFood(pot, { ...changed, locked: true })
  const next = replaceFood({ ...held, foods: spread(held.foods, rest, "base") }, changed)
  if (grams > max) return { pot: next, problem: "tooMuch" }
  return { pot: returnToDivision(pot, item, next) ?? next }
}

/**
 * Puts a typed food back in the division when that is what the division gives, or the others could
 * end 1 g away from where they started. When it would move them by more than that rounding, the
 * proportion they have wins.
 */
function returnToDivision(pot: Pot, before: PotFood, typed: Pot): Pot | undefined {
  const isTyped = (item: PotFood) => item.food.id === before.food.id
  const divided = divide(replaceFood(pot, { ...before, locked: false, moved: false })).foods
  // Within half a gram of the typed food, for that food and for all the others.
  const isSame = typed.foods.every((item, index) => {
    const other = divided[index] ?? item
    return Math.round((getKcal(other) - getKcal(item)) / getKcalPerGram(before)) === 0
  })
  if (!isSame) return undefined
  return {
    ...pot,
    foods: divided.map((item) => (isTyped(item) ? { ...item, locked: before.locked } : item)),
  }
}

/** Whole grams the person can type. Both are the same when no other food can adjust. */
export function getGramsRange(pot: Pot, id: string): { min: number; max: number } {
  const item = findFood(pot, id)
  if (!item) return { min: 0, max: 0 }
  if (!hasKcal(item)) return { min: 0, max: Infinity }
  const others = pot.foods.filter((other) => other !== item)
  const now = Math.round(item.grams)
  // The rounding of the locked foods can leave 1 g less than the food already has.
  const max = Math.max(Math.round(getRoom(pot, others) / getKcalPerGram(item)), now)
  if (others.some((other) => isFree(other) && other.base !== 0)) return { min: 0, max }
  return { min: now, max: reachesKcal(pot) ? now : max }
}

/**
 * False when the foods add up to less than the pot, because nothing unlocked can take the rest.
 * An empty pot is false too.
 */
export const reachesKcal = ({ kcal, foods }: Pot): boolean =>
  isRounding(kcal - getTotals(foods).kcal, foods)

/** Whether the foods add up to these calories. The grams are whole, so they can be a little above or below. */
export const matchesKcal = (kcal: number, foods: readonly Weighed[]): boolean =>
  isRounding(Math.abs(kcal - getTotals(foods).kcal), foods)

/** Whether half a gram of each food has these calories. */
function isRounding(kcal: number, foods: readonly Weighed[]): boolean {
  const roundingKcal = sum(foods.map(({ food }) => (0.5 * food.per100g.kcal) / 100))
  // Whole millionths, because floating point keeps 87.5 g as 87.49999999999999.
  return Math.round((kcal - roundingKcal) * 1e6) <= 0
}

/** Of the rounded grams, because that is what the person weighs. */
export function getTotals(foods: readonly Weighed[]) {
  const total = (pick: (per100g: Food["per100g"]) => number) =>
    sum(foods.map(({ food, grams }) => (Math.round(grams) * pick(food.per100g)) / 100))
  return {
    grams: sum(foods.map(({ grams }) => Math.round(grams))),
    kcal: total(({ kcal }) => kcal),
    protein: total(({ protein }) => protein),
    carbs: total(({ carbs }) => carbs),
    fat: total(({ fat }) => fat),
    // Nobody measured the fiber of some foods. The total is only of the others.
    fiber: total(({ fiber }) => fiber ?? 0),
  }
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

const findFood = (pot: Pot, id: string) => pot.foods.find(({ food }) => food.id === id)

const replaceFood = (pot: Pot, changed: PotFood): Pot => ({
  ...pot,
  foods: pot.foods.map((item) => (item.food.id === changed.food.id ? changed : item)),
})

const getProtein = ({ food }: PotFood, grams: number) => (grams * food.per100g.protein) / 100
const getKcalPerGram = ({ food }: PotFood) => food.per100g.kcal / 100
const getKcal = (item: PotFood) => item.grams * getKcalPerGram(item)
const getBaseKcal = (item: PotFood) => item.base * getKcalPerGram(item)

const hasKcal = ({ food }: PotFood) => food.per100g.kcal !== 0
const isMain = ({ food }: PotFood) => PORTIONS[food.group] === "main"
const isProtein = ({ food }: PotFood) => food.group === "protein" || food.group === "dish"

/** The division changes only these. A food with no calories cannot help to reach them. */
const isFree = (item: PotFood) => !item.locked && hasKcal(item)
const isFreeMain = (item: PotFood) => isFree(item) && isMain(item)
const isFreePortion = (item: PotFood) => isFree(item) && !isMain(item)
const hasMainPart = (foods: readonly PotFood[]) =>
  foods.some((item) => isFreeMain(item) && item.base !== 0)

/** What the locked foods leave. They count with the grams that the person weighs. */
const getRoom = ({ kcal }: Pot, foods: readonly PotFood[]) =>
  Math.max(kcal - getTotals(foods.filter(({ locked }) => locked)).kcal, 0)

/**
 * Divides the calories again. Once the person moved a main food, the main foods keep the proportion
 * between them, and the added one enters with the share the automatic division would give it.
 */
function divide(pot: Pot, addedId?: string): Pot {
  const foods = setPortions(forgetZeros(pot.foods))
  const room = getRoom(pot, foods)
  const getAutomaticGrams = planMain({ ...pot, foods }, room)

  const old = foods.filter((item) => isFreeMain(item) && item.food.id !== addedId)
  const remembers = old.some(({ moved }) => moved)
  // A main food at 0 g stays there, unless all of them are.
  const by = old.some(({ grams }) => grams !== 0) ? "grams" : "base"
  const oldKcal = sum(old.map((item) => item[by] * getKcalPerGram(item)))
  const automaticKcal = sum(old.map((item) => getAutomaticGrams(item) * getKcalPerGram(item)))
  const scale = oldKcal / automaticKcal || 1

  const weighed = foods.map((item) => {
    if (!isFreeMain(item) || (remembers && item.food.id !== addedId)) return item
    const grams = getAutomaticGrams(item) * scale
    return { ...item, grams, base: grams }
  })
  return { ...pot, foods: spread(weighed, room, by) }
}

/** When the person typed 0 for every food that is left, they take part again. */
function forgetZeros(foods: readonly PotFood[]): readonly PotFood[] {
  const free = foods.filter(isFree)
  if (!free.every(({ moved, base }) => moved && base === 0)) return foods
  return foods.map((item) => (free.includes(item) ? { ...item, moved: false } : item))
}

function setPortions(foods: readonly PotFood[]): PotFood[] {
  const vegetables = foods.filter(({ food }) => food.group === "vegetable").length
  return foods.map((item) => {
    const portion = PORTIONS[item.food.group]
    if (portion === "main" || item.moved) return item
    const isVegetable = item.food.group === "vegetable"
    return {
      ...item,
      base: isVegetable ? Math.min(portion, ALL_VEGETABLES_GRAMS / vegetables) : portion,
    }
  })
}

const getPortionsKcal = (foods: readonly PotFood[]) =>
  sum(foods.filter(isFreePortion).map(getBaseKcal))

/** How much the fixed portions shrink to fit, or grow when no main food can take the rest. */
function getPortionFactor(foods: readonly PotFood[], room: number): number {
  const portionsKcal = getPortionsKcal(foods)
  if (portionsKcal === 0) return 1
  const factor = room / portionsKcal
  return hasMainPart(foods) ? Math.min(factor, 1) : factor
}

/** The grams of each unlocked main food in the automatic division. */
function planMain(pot: Pot, room: number): (item: PotFood) => number {
  const main = pot.foods.filter(isFreeMain)
  const getPart = (item: PotFood) => {
    if (isProtein(item)) return 1
    const { group } = item.food
    const parts = group === "starch" ? STARCH_PARTS : BEANS_PARTS
    return parts / main.filter(({ food }) => food.group === group).length
  }
  const getShare = (item: PotFood, side: PotFood[]) => getPart(item) / sum(side.map(getPart))
  const getProteinDensity = (side: PotFood[]) =>
    sum(
      side.map(
        (item) => (getShare(item, side) * item.food.per100g.protein) / item.food.per100g.kcal
      )
    )

  // With no room, the whole pot decides: the foods need a part for when there is room.
  const kcal = Math.max(room - getPortionsKcal(pot.foods), 0) || pot.kcal
  const settledProtein = sum([
    ...pot.foods.filter(({ locked }) => locked).map((item) => getProtein(item, item.grams)),
    ...pot.foods.filter(isFreePortion).map((item) => getProtein(item, item.base)),
  ])
  const neededDensity = (pot.kcal * pot.proteinPerKcal - settledProtein) / kcal

  const proteins = main.filter(isProtein)
  const others = main.filter((item) => !isProtein(item))
  const proteinShare = getProteinShare()
  return (item) => {
    const share = isProtein(item)
      ? proteinShare * getShare(item, proteins)
      : (1 - proteinShare) * getShare(item, others)
    return (share * kcal) / getKcalPerGram(item)
  }

  function getProteinShare(): number {
    if (proteins.length === 0) return 0
    if (others.length === 0) return 1
    const low = getProteinDensity(others)
    const high = getProteinDensity(proteins)
    if (high <= low) return MIN_PROTEIN_SHARE
    const share = (neededDensity - low) / (high - low)
    return Math.min(Math.max(share, MIN_PROTEIN_SHARE), MAX_PROTEIN_SHARE)
  }
}

/** Gives the room to the unlocked foods: the portions first, and the main foods share the rest. */
function spread(foods: readonly PotFood[], room: number, by: "grams" | "base"): PotFood[] {
  const factor = getPortionFactor(foods, room)
  const left = Math.max(room - getPortionsKcal(foods), 0)
  const mainKcal = sum(foods.filter(isFreeMain).map((item) => item[by] * getKcalPerGram(item)))
  return foods.map((item) => {
    if (item.locked) return item
    if (!hasKcal(item)) return { ...item, grams: item.base }
    if (!isMain(item)) return { ...item, grams: item.base * factor }
    const grams = (item[by] * left) / (mainKcal || 1)
    return { ...item, grams, base: grams || item.base }
  })
}
