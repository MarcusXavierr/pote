import assert from "node:assert/strict"
import { test } from "node:test"
import { COMMON_FOODS } from "./commonFoods.ts"
import type { Food } from "./food.ts"
import { searchFoods } from "./searchFoods.ts"

const PER_100G = { kcal: 100, protein: 1, carbs: 2, fat: 3, fiber: null }

function createFood(name: string, food: Partial<Food> = {}): Food {
  return {
    id: `test:${name}`,
    name,
    aliases: [],
    group: "starch",
    swatch: "rice",
    hasCookedVersion: false,
    isCookingFat: false,
    per100g: PER_100G,
    ...food,
  }
}

/** Each result as people read it: "Mandioca, cozida · macaxeira". */
const search = (foods: Food[], text: string) =>
  searchFoods(foods, text)?.map(({ food, aliases }) => [food.name, ...aliases].join(" · "))

const CASSAVA = createFood("Mandioca, cozida", { aliases: ["aipim", "macaxeira"] })

test("the search starts at two letters, however they are written", () => {
  const foods = [createFood("Ovo cozido")]
  for (const text of ["", "o", " o ", "o,", "ó"]) assert.equal(search(foods, text), undefined)
  for (const text of ["ov", "OV", "o c"]) assert.deepEqual(search(foods, text), ["Ovo cozido"])
})

test("a search with no match is an empty list", () => {
  assert.deepEqual(search([createFood("Ovo cozido")], "pizza"), [])
})

test("case, accents and punctuation do not matter, in the search and in the names", () => {
  const foods = [createFood("Açaí, congelado"), createFood("Couve-flor, CRUA")]
  for (const text of ["acai", "AÇAÍ", "açaí,congelado"]) {
    assert.deepEqual(search(foods, text), ["Açaí, congelado"])
  }
  for (const text of ["couve flor", "Couve-Flor", "crua"]) {
    assert.deepEqual(search(foods, text), ["Couve-flor, CRUA"])
  }
})

test("every typed word must be somewhere in the food", () => {
  const foods = [createFood("Frango, cozido"), createFood("Frango, grelhado")]
  assert.deepEqual(search(foods, "grelhado frango"), ["Frango, grelhado"])
})

test("a whole word comes before the start of a word, and that before the middle", () => {
  const foods = [createFood("Batata"), createFood("Atabaque"), createFood("Pinha ata")]
  assert.deepEqual(search(foods, "ata"), ["Pinha ata", "Atabaque", "Batata"])
})

test("with several words, the weakest match counts", () => {
  const foods = [createFood("Arroz recozido"), createFood("Arrozes cozidos")]
  assert.deepEqual(search(foods, "arroz cozi"), ["Arrozes cozidos", "Arroz recozido"])
})

test("a food found by an alias shows it, and one found by its name does not", () => {
  assert.deepEqual(search([CASSAVA], "macaxeira"), ["Mandioca, cozida · macaxeira"])
  assert.deepEqual(search([CASSAVA], "macaxeira cozida"), ["Mandioca, cozida · macaxeira"])
  assert.deepEqual(search([CASSAVA], "mandioca"), ["Mandioca, cozida"])
})

test("the aliases follow the typed words and never repeat", () => {
  const food = createFood("Pinha", { aliases: ["ata", "fruta do conde"] })
  assert.deepEqual(search([food], "conde ata fruta"), ["Pinha · fruta do conde · ata"])
})

test("the alias is needed only when it matches better than the name", () => {
  const food = createFood("Queijo muçarela", { aliases: ["queijo mussarela", "queijinho"] })
  assert.deepEqual(search([food], "queijo"), ["Queijo muçarela"])
  assert.deepEqual(search([food], "quei"), ["Queijo muçarela"])
  assert.deepEqual(search([food], "queijinho"), ["Queijo muçarela · queijinho"])
  const potato = createFood("Batata", { aliases: ["ata"] })
  assert.deepEqual(search([potato], "ata"), ["Batata · ata"])
})

test("among the aliases, the best match wins, then the earliest word, then the first alias", () => {
  const food = createFood("Pinha", {
    aliases: ["contas", "fruta conta", "conta doce", "conta boa"],
  })
  assert.deepEqual(search([food], "conta"), ["Pinha · conta doce"])
})

test("a name comes before an equally good alias, and after a better one", () => {
  const foods = [
    createFood("Pinha", { aliases: ["ata"] }),
    createFood("Doce de ata"),
    createFood("Atas"),
  ]
  assert.deepEqual(search(foods, "ata"), ["Doce de ata", "Pinha · ata", "Atas"])
})

test("the earlier the word, the better", () => {
  const foods = [createFood("Creme de leite"), createFood("Doce leite"), createFood("Leite puro")]
  assert.deepEqual(search(foods, "leite"), ["Leite puro", "Doce leite", "Creme de leite"])
})

test("with several words, the earliest one gives the position", () => {
  const foods = [createFood("Um frango bem grelhado"), createFood("Frango ao molho, grelhado")]
  for (const text of ["frango grelhado", "grelhado frango"]) {
    assert.deepEqual(search(foods, text), ["Frango ao molho, grelhado", "Um frango bem grelhado"])
  }
})

test("a word that appears twice counts at its best place", () => {
  const foods = [createFood("Pão com ovo"), createFood("Ovos e mais ovo, ovo")]
  assert.deepEqual(search(foods, "ovo"), ["Pão com ovo", "Ovos e mais ovo, ovo"])
  const repeated = [createFood("Um ovo"), createFood("Ovo com ovo")]
  assert.deepEqual(search(repeated, "ovo"), ["Ovo com ovo", "Um ovo"])
})

test("between equal matches, a raw food goes after the others when it has a cooked version", () => {
  const foods = [
    createFood("Ovo cru", { hasCookedVersion: true }),
    createFood("Ovo de codorna, cru"),
    createFood("Ovo frito na manteiga"),
  ]
  assert.deepEqual(search(foods, "ovo"), [
    "Ovo de codorna, cru",
    "Ovo frito na manteiga",
    "Ovo cru",
  ])
})

test("then the name with fewer words before the comma comes first, and then the order of the list", () => {
  const foods = [
    createFood("Pão de queijo, assado"),
    createFood("Pão integralíssimo"),
    createFood("Pão doce, com creme e coco"),
    createFood("Pão, de ontem à noite"),
  ]
  assert.deepEqual(search(foods, "pão"), [
    "Pão, de ontem à noite",
    "Pão integralíssimo",
    "Pão doce, com creme e coco",
    "Pão de queijo, assado",
  ])
})

test("foods with no calories do not appear", () => {
  const foods = [
    createFood("Sal grosso", { per100g: { ...PER_100G, kcal: 0 } }),
    createFood("Salsa", { per100g: { ...PER_100G, kcal: 1 } }),
  ]
  assert.deepEqual(search(foods, "sal"), ["Salsa"])
})

test("between equal matches, the common foods come first, in the order of their list", () => {
  const foods = [
    createFood("Feijão"),
    createFood("Feijão do fim da lista, cru", { id: COMMON_FOODS.at(-1), hasCookedVersion: true }),
    createFood("Feijão do começo da lista", { id: COMMON_FOODS[0] }),
  ]
  assert.deepEqual(search(foods, "feijão"), [
    "Feijão do começo da lista",
    "Feijão do fim da lista, cru",
    "Feijão",
  ])
})

test("a common food never comes before a better match", () => {
  const common = { id: COMMON_FOODS[0] }
  const leite = [createFood("Creme de leite", common), createFood("Leite com muito café")]
  assert.deepEqual(search(leite, "leite"), ["Leite com muito café", "Creme de leite"])
  const ata = [createFood("Pinha", { ...common, aliases: ["ata"] }), createFood("Doce de ata")]
  assert.deepEqual(search(ata, "ata"), ["Doce de ata", "Pinha · ata"])
  const ovo = [createFood("Ovos mexidos", common), createFood("Pão com ovo")]
  assert.deepEqual(search(ovo, "ovo"), ["Pão com ovo", "Ovos mexidos"])
})
