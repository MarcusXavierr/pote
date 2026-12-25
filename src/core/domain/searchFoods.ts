import { COMMON_FOODS } from "./commonFoods.ts"
import type { Food } from "./food.ts"

export type FoodMatch = {
  food: Food
  /** Only those the search needed. */
  aliases: string[]
}

/** Where a typed word is in a food. In every field, the lower the better. */
type Place = {
  /** 0 for a whole word, 1 for the start of a word, 2 for the middle. */
  quality: number
  /** Undefined when the word is in the name. */
  alias?: string
  /** 0 for the first word of the name or of the alias. */
  position: number
}

const MIN_LETTERS = 2

/**
 * Every food that has all the typed words, in the order of ADR-0004, ADR-0005 and ADR-0009. Undefined
 * while the text has fewer than 2 letters.
 */
export function searchFoods(foods: readonly Food[], text: string): FoodMatch[] | undefined {
  const typed = toWords(text)
  if (typed.join().length < MIN_LETTERS) return undefined
  return foods
    .filter((food) => food.per100g.kcal !== 0)
    .flatMap((food) => matchFood(food, typed) ?? [])
    .toSorted((a, b) => comparePlaces(a.place, b.place) || compareEqualMatches(a.food, b.food))
}

function matchFood(food: Food, typed: string[]) {
  const texts = [
    { words: toWords(food.name) },
    ...food.aliases.map((alias) => ({ alias, words: toWords(alias) })),
  ]
  const places = typed.flatMap((word) => {
    const found = texts.flatMap(({ words, ...source }) =>
      words.flatMap((candidate, position) => {
        const quality = getQuality(candidate, word)
        return quality === undefined ? [] : { ...source, quality, position }
      })
    )
    return found.toSorted(comparePlaces)[0] ?? []
  })
  if (places.length !== typed.length) return undefined

  const aliases = [...new Set(places.flatMap(({ alias }) => alias ?? []))]
  const place: Place = {
    quality: Math.max(...places.map(({ quality }) => quality)),
    alias: aliases[0],
    position: Math.min(...places.map(({ position }) => position)),
  }
  return { food, aliases, place }
}

const comparePlaces = (a: Place, b: Place) =>
  a.quality - b.quality ||
  Number(a.alias !== undefined) - Number(b.alias !== undefined) ||
  a.position - b.position

const compareEqualMatches = (a: Food, b: Food) =>
  getCommonOrder(a) - getCommonOrder(b) ||
  Number(a.hasCookedVersion) - Number(b.hasCookedVersion) ||
  countNameWords(a) - countNameWords(b)

function getCommonOrder({ id }: Food) {
  const order = COMMON_FOODS.indexOf(id)
  return order === -1 ? COMMON_FOODS.length : order
}

/** Up to the first comma: 2 in "Arroz branco, cozido". */
function countNameWords({ name }: Food) {
  const [beforeComma = name] = name.split(",")
  return toWords(beforeComma).length
}

function getQuality(word: string, typed: string) {
  if (word === typed) return 0
  if (word.startsWith(typed)) return 1
  return word.includes(typed) ? 2 : undefined
}

/** Without case, accents and punctuation: "Couve-flor, crua" → couve, flor, crua. */
const toWords = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .match(/[\p{L}\p{N}]+/gu) ?? []
