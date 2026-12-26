import type { Goals } from "./goals.ts"
import {
  divideFoods,
  getTotals,
  type Ingredient,
  matchesKcal,
  type Pot,
  PORTIONS,
  startPot,
  type Weighed,
} from "./pot.ts"
import type { PotDraft } from "./potEditor.ts"

/**
 * A pot as text for an address: "560.t410-148.t3-100" is 560 kcal, 148 g of `taco:410` and 100 g of `taco:3`, in the
 * order of the list. People keep these links, so what one means today can never change (ADR-0011). Something new must
 * be written in a way that `LINK` refuses today: half a pot would be worse than none.
 */
const LINK = /^[1-9]\d{0,3}(?:\.[tu]\d+-(?:0|[1-9]\d{0,5})){1,100}$/

/** What each letter means at the start of an id. */
const SOURCES = new Map([
  ["t", "taco:"],
  ["u", "usda:"],
])
const LETTERS = new Map([...SOURCES].map(([letter, source]) => [source, letter]))
const shorten = (id: string) => id.replace(/[^:]*:/, (source) => LETTERS.get(source) ?? source)
const lengthen = (code: string) => code.replace(/./, (letter) => SOURCES.get(letter) ?? letter)

const MAX_KCAL = 9999

/** Undefined when the pot weighs nothing, or has something that a link cannot have. */
export function toPotLink({ kcal, foods }: Pot): string | undefined {
  if (getTotals(foods).grams === 0) return undefined
  const parts = foods.map(({ food, grams }) => `${shorten(food.id)}-${Math.round(grams)}`)
  const link = [kcal, ...parts].join(".")
  return LINK.test(link) ? link : undefined
}

type OpenOptions = {
  /** By id. */
  catalog: ReadonlyMap<string, Ingredient>
  /** Of who opens it. They decide only the protein of the later changes. */
  goals: Goals | null
}

/**
 * The pot of a link, with its grams, all unlocked, and from no lunchbox. When the foods do not add up to its calories,
 * the pot has the calories of the foods. Undefined when any part of the text, which anybody can write, is not right.
 */
export function openPotLink(text: string, { catalog, goals }: OpenOptions): PotDraft | undefined {
  if (!LINK.test(text)) return undefined
  const [kcalText, ...parts] = text.split(".")
  const weighed = parts.flatMap((part) => {
    const dash = part.indexOf("-")
    const food = catalog.get(lengthen(part.slice(0, dash)))
    return food ? [{ food, grams: Number(part.slice(dash + 1)) }] : []
  })
  // One unknown or repeated food is enough.
  if (new Set(weighed.map(({ food }) => food.id)).size !== parts.length) return undefined

  const totals = getTotals(weighed)
  if (totals.grams === 0) return undefined
  const written = Number(kcalText)
  // Foods with no calories, such as coffee, say nothing about those of the pot.
  const kcal = matchesKcal(written, weighed) ? written : Math.round(totals.kcal) || written
  if (kcal > MAX_KCAL) return undefined
  return { pot: weighFoods({ ...startPot(goals), kcal }, weighed), kcalTyped: true }
}

/**
 * Puts these foods in the pot with these grams, so that a later change keeps the proportions between them. The link
 * does not say whether somebody chose the grams of a portion, so those that the division would give are automatic.
 */
function weighFoods(pot: Pot, weighed: readonly Weighed[]): Pot {
  const divide = (items: readonly Weighed[]) =>
    divideFoods(
      pot,
      items.map(({ food }) => food)
    ).foods
  // With no main food to take the calories, the portions grow to fill the pot.
  const portions = divide(weighed.filter(({ food }) => !isMain(food)))
  const hasMain = weighed.some(({ food, grams }) => isMain(food) && grams !== 0)
  const foods = divide(weighed).map((item, index) => {
    const usual = portions.find(({ food }) => food === item.food) ?? item
    const { grams } = weighed[index] ?? item
    const isPortion =
      !isMain(item.food) && [usual.grams, usual.base].some((amount) => Math.round(amount) === grams)
    if (grams === 0 || isPortion) return { ...usual, grams }
    // The base is the size before it grew.
    const growth = hasMain ? 1 : usual.grams / usual.base
    return { ...usual, grams, moved: true, base: grams / growth }
  })
  return { ...pot, foods }
}

const isMain = ({ group }: Ingredient) => PORTIONS[group] === "main"
