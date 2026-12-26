import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { z } from "zod"
import { COMMON_FOODS } from "../core/domain/commonFoods.ts"
import type { FoodGroup } from "../core/domain/food.ts"
import type { Locale } from "../core/domain/locale.ts"
import { startPot } from "../core/domain/pot.ts"
import { openPotLink, toPotLink } from "../core/domain/potLink.ts"
import { searchFoods } from "../core/domain/searchFoods.ts"
import { createFoodCatalog } from "./foodCatalog.ts"

const readText = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")

const FILE = readText("./foods.json")
const TOKENS = readText("../ui/styles/tokens.css")

const COLS = [
  "id",
  "name_pt",
  "name_en",
  "category",
  "portion_group",
  "state",
  "swatch",
  "kcal",
  "protein_g",
  "carb_g",
  "fat_g",
  "fiber_g",
  "raw_id",
  "aliases",
] as const

const GROUPS = [
  "starch",
  "beans",
  "protein",
  "dish",
  "vegetable",
  "fat",
  "sauce",
  "nuts",
  "cheese",
  "sweet",
  "fruit",
  "drink",
] as const satisfies FoodGroup[]

const text = z.string().min(1)
const amount = z.number().nonnegative()

const fileSchema = z.object({
  version: z.literal(1),
  sources: z.strictObject({ taco: text, usda: text }),
  cols: z.tuple(COLS.map((name) => z.literal(name)) as [z.ZodLiteral, ...z.ZodLiteral[]]),
  rows: z.array(
    z.tuple([
      z.string().regex(/^(taco|usda):\d+$/),
      text,
      text,
      text,
      z.enum(GROUPS),
      z.enum(["raw", "cooked"]).nullable(),
      text,
      amount,
      amount,
      amount,
      amount,
      amount.nullable(),
      z.string().nullable(),
      z.array(text),
    ])
  ),
})

const { cols, rows, ...rest } = fileSchema.parse(JSON.parse(FILE))
const getColumn = (name: (typeof COLS)[number]) => rows.map((row) => row[COLS.indexOf(name)])

const createCatalog = (file = FILE, status = 200) =>
  createFoodCatalog({
    url: "/assets/foods.json",
    sources: [],
    download: async () => new Response(file, { status }),
  })

/** Each result as people read it, from the real file: "Mandioca, cozida · macaxeira". */
async function search(typed: string, locale: Locale = "pt-BR") {
  const matches = searchFoods(await createCatalog().load(locale), typed) ?? []
  return matches.map(({ food, aliases }) => [food.name, ...aliases].join(" · "))
}

const loadCassava = async (locale: Locale) =>
  (await createCatalog().load(locale)).find(({ id }) => id === "taco:129")

test("every id is unique, and so is every name in each language", () => {
  for (const name of ["id", "name_pt", "name_en"] as const) {
    assert.equal(new Set(getColumn(name)).size, rows.length)
  }
})

test("every raw version is another food of the file", () => {
  const ids = new Set(getColumn("id"))
  assert.deepEqual(
    getColumn("raw_id").filter((id) => id !== null && !ids.has(id)),
    []
  )
})

test("every swatch has its four colors", () => {
  for (const swatch of new Set(getColumn("swatch"))) {
    for (const suffix of ["", "-tint", "-ink", "-on"]) {
      assert.ok(
        TOKENS.includes(`--food-${String(swatch)}${suffix}: `),
        `${String(swatch)}${suffix}`
      )
    }
  }
})

test("every common food is in the file, once in the list", () => {
  const ids = new Set(getColumn("id"))
  assert.deepEqual(
    COMMON_FOODS.filter((id) => !ids.has(id)),
    []
  )
  assert.equal(new Set(COMMON_FOODS).size, COMMON_FOODS.length)
})

test("every food can be in the link of a pot", async () => {
  const foods = await createCatalog().load("pt-BR")
  const catalog = new Map(foods.map((food) => [food.id, food]))
  for (const food of foods) {
    const item = { food, grams: 7, base: 7, locked: false, moved: false }
    const link = toPotLink({ ...startPot(null), foods: [item] })
    assert.ok(link, `${food.id} has no link`)
    assert.deepEqual(
      openPotLink(link, { catalog, goals: null })?.pot.foods.map((opened) => opened.food.id),
      [food.id]
    )
  }
})

// People keep these links. If one fails, the change is wrong: never edit this list, only add to it.
for (const [link, pot] of [
  [
    "560.t410-148.t3-100.t561-199.t100-80.t109-80",
    "560 kcal: taco:410 148, taco:3 100, taco:561 199, taco:100 80, taco:109 80",
  ],
  [
    "800.t410-88.t3-220.t561-124.t100-80.t109-80",
    "560 kcal: taco:410 88, taco:3 220, taco:561 124, taco:100 80, taco:109 80",
  ],
  ["650.t410-409.t3-0", "650 kcal: taco:410 409, taco:3 0"],
  ["650.u20047-528", "650 kcal: usda:20047 528"],
] as const) {
  test(`the old link ${link} still opens the same pot`, async () => {
    const foods = await createCatalog().load("pt-BR")
    const catalog = new Map(foods.map((food) => [food.id, food]))
    const opened = openPotLink(link, { catalog, goals: null })?.pot
    const items = opened?.foods.map(({ food, grams }) => `${food.id} ${grams}`)
    assert.equal(`${opened?.kcal} kcal: ${items?.join(", ")}`, pot)
  })
}

test("a food has its values by name, in the language of the page", async () => {
  const values = {
    id: "taco:129",
    group: "starch",
    swatch: "rice",
    hasCookedVersion: false,
    isCookingFat: false,
    per100g: { kcal: 125, protein: 0.6, carbs: 30.1, fat: 0.3, fiber: 1.6 },
  }
  assert.deepEqual(await loadCassava("pt-BR"), {
    ...values,
    name: "Mandioca, cozida",
    aliases: ["aipim", "macaxeira"],
  })
  assert.deepEqual(await loadCassava("en"), { ...values, name: "Cassava, boiled", aliases: [] })
})

test("a raw food knows that it has a cooked version", async () => {
  const foods = await createCatalog().load("pt-BR")
  const has = (name: string) => foods.find((food) => food.name === name)?.hasCookedVersion
  assert.equal(has("Mandioca, crua"), true)
  assert.equal(has("Banana-prata, crua"), false)
})

test("oils and butters are cooking fats, and bacon is not", async () => {
  const foods = await createCatalog().load("pt-BR")
  const isCookingFat = (id: string) => foods.find((food) => food.id === id)?.isCookingFat
  assert.equal(isCookingFat("taco:260"), true)
  assert.equal(isCookingFat("taco:262"), true)
  assert.equal(isCookingFat("usda:10862"), false)
})

test("fiber that nobody measured stays unknown", async () => {
  const foods = await createCatalog().load("pt-BR")
  assert.equal(foods.find(({ name }) => name === "Arroz japonês, cozido")?.per100g.fiber, null)
})

test("the order of the columns does not matter", async () => {
  const reversed = JSON.stringify({
    ...rest,
    cols: cols.toReversed(),
    rows: rows.map((row) => row.toReversed()),
  })
  const foods = await createCatalog(reversed).load("pt-BR")
  assert.equal(foods.length, rows.length)
  assert.deepEqual(foods, await createCatalog().load("pt-BR"))
})

for (const [problem, catalog] of [
  ["that is not there", createCatalog(FILE, 404)],
  ["of another version", createCatalog(JSON.stringify({ ...rest, version: 2, cols, rows }))],
  [
    "without a column",
    createCatalog(JSON.stringify({ ...rest, cols: ["id", ...cols.slice(2)], rows })),
  ],
  ["that is not JSON", createCatalog("<!doctype html>")],
] as const) {
  test(`a file ${problem} rejects`, async () => {
    await assert.rejects(catalog.load("pt-BR"))
  })
}

for (const [typed, first] of [
  ["macarrão", "Macarrão, cozido"],
  ["feijao", "Feijão carioca, cozido"],
  ["arroz", "Arroz branco, cozido"],
  ["leite", "Leite integral"],
  ["frango grelhado", "Peito de frango sem pele, grelhado"],
  ["ovo", "Ovo cozido"],
  ["azeite", "Azeite de oliva extra virgem"],
  ["óleo", "Óleo de soja"],
  ["macaxeira cozida", "Mandioca, cozida · macaxeira"],
  ["mandioca", "Mandioca, cozida"],
  ["aipim", "Mandioca, cozida · aipim"],
] as const) {
  test(`"${typed}" opens "${first}"`, async () => {
    assert.equal((await search(typed))[0], first)
  })
}

test('"ata" finds the fruit before the potatoes', async () => {
  const names = await search("ata")
  assert.equal(names[0], "Pinha, crua · ata")
  assert.ok(names.some((name) => name.startsWith("Batata")))
})

test('"fran" already finds the chicken', async () => {
  assert.ok((await search("fran")).includes("Peito de frango sem pele, grelhado"))
})

test('"banana" opens a raw banana', async () => {
  assert.match((await search("banana"))[0] ?? "", /^Banana-.+, crua$/)
})

test("a comma in the search changes nothing", async () => {
  const names = await search("frango, grelhado")
  assert.notEqual(names.length, 0)
  assert.deepEqual(names, await search("frango grelhado"))
})

test("salt does not appear", async () => {
  const names = await search("sal")
  assert.notEqual(names.length, 0)
  assert.deepEqual(
    names.filter((name) => name.startsWith("Sal ")),
    []
  )
})

test("in English the search uses the English names, with no aliases", async () => {
  assert.equal((await search("beans", "en"))[0], "Carioca beans, cooked")
  assert.deepEqual(await search("macaxeira", "en"), [])
})
