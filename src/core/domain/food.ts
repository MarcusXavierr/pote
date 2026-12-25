export type Food = {
  /** Permanent: it is what a saved pot keeps. */
  id: string
  /** In the language of the page. */
  name: string
  /** Other names people use. Empty in English. */
  aliases: readonly string[]
  /** Paint with `var(--food-<swatch>)`. */
  swatch: string
  /** It is raw, and another food is the same one cooked. */
  hasCookedVersion: boolean
  /** Grams, except `kcal`. `fiber` is null when nobody measured it, which is not zero. */
  per100g: { kcal: number; protein: number; carbs: number; fat: number; fiber: number | null }
}
