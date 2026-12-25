import type { Food } from "../domain/food.ts"
import type { Locale } from "../domain/locale.ts"

export interface FoodCatalog {
  /** Citations of where the values come from. The licenses ask for them. */
  readonly sources: readonly string[]
  /** Every food, with names in this language. Rejects when the file cannot be loaded or read. */
  load(locale: Locale): Promise<Food[]>
}
