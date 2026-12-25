import type { Food, FoodGroup } from "../core/domain/food.ts"
import type { Locale } from "../core/domain/locale.ts"
import type { FoodCatalog } from "../core/ports/FoodCatalog.ts"

const VERSION = 1

/** The columns the site reads. The file has more, and may change their order. */
const COLUMNS = [
  "id",
  "name_pt",
  "name_en",
  "category",
  "portion_group",
  "swatch",
  "kcal",
  "protein_g",
  "carb_g",
  "fat_g",
  "fiber_g",
  "raw_id",
  "aliases",
] as const

type Row = {
  id: string
  name_pt: string
  name_en: string
  category: string
  portion_group: FoodGroup
  swatch: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  fiber_g: number | null
  raw_id: string | null
  /** In Portuguese. */
  aliases: string[]
}

type FoodsFile = { version: number; cols: string[]; rows: unknown[][] }

type FoodCatalogOptions = {
  /** Where `foods.json` is. */
  url: string
  sources: readonly string[]
  download?: (url: string) => Promise<Response>
}

/** Reads `foods.json`, made by pote-data-pipeline. A unit test checks its rows, and not each browser. */
export function createFoodCatalog({
  url,
  sources,
  download = fetch,
}: FoodCatalogOptions): FoodCatalog {
  return {
    sources,
    async load(locale) {
      const response = await download(url)
      if (!response.ok) throw new Error(`${url} answered ${response.status}`)
      const rows = readRows((await response.json()) as FoodsFile)
      const cookedFrom = new Set(rows.map((row) => row.raw_id))
      return rows.map((row) => toFood(row, locale, cookedFrom.has(row.id)))
    },
  }
}

function readRows({ version, cols, rows }: FoodsFile): Row[] {
  if (version !== VERSION) throw new Error(`Unknown version of the foods: ${version}`)
  const missing = COLUMNS.filter((name) => !cols.includes(name))
  if (missing.length > 0) throw new Error(`The foods have no ${missing.join(", ")}`)
  return rows.map((row) => Object.fromEntries(cols.map((name, index) => [name, row[index]])) as Row)
}

const toFood = (row: Row, locale: Locale, hasCookedVersion: boolean): Food => ({
  id: row.id,
  ...(locale === "en"
    ? { name: row.name_en, aliases: [] }
    : { name: row.name_pt, aliases: row.aliases }),
  group: row.portion_group,
  swatch: row.swatch,
  hasCookedVersion,
  isCookingFat: row.category === "fats",
  per100g: {
    kcal: row.kcal,
    protein: row.protein_g,
    carbs: row.carb_g,
    fat: row.fat_g,
    fiber: row.fiber_g,
  },
})
