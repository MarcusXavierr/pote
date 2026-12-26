import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, getProteinPerKcal, type Goals } from "./goals.ts"
import { type Ingredient, type Pot, startPot } from "./pot.ts"
import { editPot, type PotDraft, type PotEdit, type PotEditor } from "./potEditor.ts"
import { openPotLink, toPotLink } from "./potLink.ts"

const createFood = (id: string, group: FoodGroup, kcal: number, protein = 0): Ingredient => ({
  id,
  group,
  per100g: { kcal, protein, carbs: 0, fat: 0, fiber: 0 },
})

const CHICKEN = createFood("taco:410", "protein", 159, 32)
const RICE = createFood("taco:3", "starch", 128, 2.5)
const BEANS = createFood("taco:561", "beans", 76, 4.8)
const BROCCOLI = createFood("taco:100", "vegetable", 25, 2.1)
const CARROT = createFood("taco:109", "vegetable", 30, 0.8)
const COFFEE = createFood("usda:14209", "drink", 0)
const TEA = createFood("usda:14355", "drink", 1)
const OIL = createFood("taco:260", "fat", 884)
const MANY = Array.from({ length: 101 }, (_, index) => createFood(`usda:${index}`, "starch", 100))
const FOODS = [CHICKEN, RICE, BEANS, BROCCOLI, CARROT, COFFEE, TEA, OIL, ...MANY]
const CATALOG = new Map(FOODS.map((food) => [food.id, food]))

const EXAMPLE = "560.t410-148.t3-100.t561-199.t100-80.t109-80"

const tryOpen = (link: string, goals: Goals | null = null) =>
  openPotLink(link, { catalog: CATALOG, goals })

function open(link: string, goals: Goals | null = null): PotDraft {
  const draft = tryOpen(link, goals)
  assert.ok(draft, `${link} was refused`)
  return draft
}

/** What the person has after these changes. */
function change(draft: PotDraft, ...edits: PotEdit[]): Pot {
  const editor: PotEditor = { draft, past: [], changed: false, unreadable: false }
  return edits.reduce((last, edit) => editPot(last, edit, null), editor).draft.pot
}

const typeGrams = ({ id }: Ingredient, grams: number): PotEdit => ({ type: "typeGrams", id, grams })
const getGrams = ({ foods }: Pot) => foods.map(({ grams }) => Math.round(grams))

const createPot = (kcal: number, ...foods: (readonly [Ingredient, number])[]): Pot => ({
  ...startPot(null),
  kcal,
  foods: foods.map(([food, grams]) => ({ food, grams, base: grams, locked: false, moved: true })),
})

describe("the link of a pot", () => {
  test("has the calories, and each food with its whole grams in the order of the list", () => {
    const pot = createPot(560, [CHICKEN, 148.4], [RICE, 99.5], [COFFEE, 0])
    assert.equal(toPotLink(pot), "560.t410-148.t3-100.u14209-0")
  })

  for (const [reason, pot] of [
    ["is empty", createPot(560)],
    ["weighs nothing", createPot(560, [CHICKEN, 0.4], [RICE, 0])],
    [
      "has a food from another source",
      createPot(560, [CHICKEN, 1], [createFood("own:1", "sauce", 9), 1]),
    ],
    [
      "has a food whose id is not a number",
      createPot(560, [createFood("taco:rice", "starch", 9), 1]),
    ],
    ["has more grams than a link can have", createPot(560, [COFFEE, 1_000_000])],
    ["has 101 foods", createPot(560, ...MANY.map((food) => [food, 1] as const))],
  ] as const) {
    test(`does not exist when it ${reason}`, () => {
      assert.equal(toPotLink(pot), undefined)
    })
  }

  test("exists for 100 foods, and they open", () => {
    const link = toPotLink(createPot(100, ...MANY.slice(1).map((food) => [food, 1] as const)))
    assert.equal(open(link ?? "").pot.foods.length, 100)
  })
})

describe("opening a link", () => {
  test("gives the same calories, foods and grams, all unlocked, and the same link again", () => {
    const { pot, kcalTyped, ...rest } = open(EXAMPLE)
    assert.equal(pot.kcal, 560)
    assert.equal(kcalTyped, true)
    assert.deepEqual(rest, {})
    assert.deepEqual(
      pot.foods.map(({ food, grams, locked }) => [food, grams, locked]),
      [
        [CHICKEN, 148, false],
        [RICE, 100, false],
        [BEANS, 199, false],
        [BROCCOLI, 80, false],
        [CARROT, 80, false],
      ]
    )
    assert.equal(toPotLink(pot), EXAMPLE)
  })

  test("takes only the protein from the goals of who opens it", () => {
    const goals: Goals = { ...DEFAULT_GOALS, macros: { kind: "preset", preset: "moreProtein" } }
    const { pot } = open(EXAMPLE, goals)
    assert.equal(pot.proteinPerKcal, getProteinPerKcal(goals))
    assert.notEqual(pot.proteinPerKcal, open(EXAMPLE).pot.proteinPerKcal)
    assert.equal(toPotLink(pot), EXAMPLE)
  })

  // 100 g of rice have 128 kcal, and half a gram has 0.64. With 100 g of oil, half a gram of each has 5.06.
  for (const [written, kcal] of [
    ["128.t3-100", 128],
    ["129.t3-100", 128],
    ["127.t3-100", 128],
    ["1017.t3-100.t260-100", 1017],
    ["1007.t3-100.t260-100", 1007],
    ["1018.t3-100.t260-100", 1012],
    ["1006.t3-100.t260-100", 1012],
    ["800.t410-88.t3-220.t561-124.t100-80.t109-80", 560],
    // Nothing here has calories to correct them.
    ["560.u14209-200", 560],
    ["560.u14355-20", 560],
  ] as const) {
    test(`${written} opens with ${kcal} kcal`, () => {
      assert.equal(open(written).pot.kcal, kcal)
    })
  }

  for (const [reason, link] of [
    ["nothing", ""],
    ["only calories", "560"],
    ["an unknown food", "560.t410-148.t99999-10"],
    ["a source that does not exist", "560.x3-10"],
    ["the same food twice", "560.t410-148.t410-1"],
    ["the same food with another number", "560.t410-148.t0410-1"],
    ["no food with grams", "560.t3-0.t410-0"],
    ["a negative number", "560.t3--5"],
    ["an exponent", "560.t3-1e3"],
    ["a decimal", "560.t3-1,5"],
    ["grams with a zero before", "560.t3-0100"],
    ["calories with a zero before", "0560.t3-100"],
    ["no calories", "0.t3-100"],
    ["calories of five digits", "10000.t3-7812"],
    ["foods of more than 9999 kcal", "9999.t3-7813"],
    ["grams of seven digits", "560.u14209-1000000"],
    ["an empty part at the end", "560.t3-100."],
    ["an empty part in the middle", "560..t3-100"],
    ["a line break at the end", "560.t3-100\n"],
    ["something before", " 560.t3-100"],
    ["digits of another alphabet", "560.t3-１００"],
    ["a part of the future", "560.t3-100-1"],
    ["a version of the future", "v2.560.t3-100"],
    ["101 foods", ["560", ...MANY.map(({ id }) => `u${id.slice(5)}-1`)].join(".")],
  ] as const) {
    test(`refuses ${reason}`, () => {
      assert.equal(tryOpen(link), undefined)
    })
  }

  test("accepts 9999 kcal, and the most grams", () => {
    assert.equal(open("9999.t3-7812").pot.kcal, 9999)
    assert.deepEqual(getGrams(open("560.u14209-999999").pot), [999_999])
  })
})

describe("changing the pot of a link", () => {
  const MORE_ROOM: PotEdit[] = [
    { type: "add", food: RICE },
    { type: "typeKcal", kcal: 300 },
  ]

  test("keeps the calories and the proportions, and the vegetables stay a portion", () => {
    const pot = change(open(EXAMPLE), typeGrams(RICE, 150))
    assert.equal(toPotLink(pot), "560.t410-124.t3-150.t561-167.t100-80.t109-80")
  })

  test("the main foods keep the grams of the link when one enters, and not the automatic ones", () => {
    const [, rice = 0, beans = 0] = getGrams(
      change(open("560.t3-100.t561-500"), { type: "add", food: CHICKEN })
    )
    assert.ok(Math.abs(beans / rice - 5) < 0.1)
  })

  test("the main foods keep their proportion even when the division would give the same grams", () => {
    const [, rice = 0, beans = 0] = getGrams(
      change(open("560.t3-328.t561-184"), {
        type: "add",
        food: createFood("usda:1", "starch", 100),
      })
    )
    assert.ok(Math.abs(rice / beans - 328 / 184) < 0.05, `${rice} g and ${beans} g`)
  })

  test("foods at 0 g come back when there is room", () => {
    const draft = open("560.t410-352.t3-0.t561-0.t100-0.t109-0")
    assert.deepEqual(getGrams(draft.pot), [352, 0, 0, 0, 0])
    assert.deepEqual(getGrams(change(draft, typeGrams(CHICKEN, 150))), [150, 163, 91, 80, 80])
  })

  for (const link of ["650.t100-2600", "650.t3-0.t100-2600"]) {
    test(`a portion that grew to fill the pot goes back to its size when a main food enters: ${link}`, () => {
      const { foods } = change(open(link), { type: "add", food: CHICKEN })
      assert.equal(Math.round(foods.at(-1)?.grams ?? 0), 80)
      assert.notEqual(foods[0]?.grams, 0)
    })
  }

  test("a portion that somebody chose keeps its size", () => {
    const draft = open("560.t3-399.t100-200")
    assert.deepEqual(getGrams(change(draft, { type: "typeKcal", kcal: 700 })), [508, 200])
  })

  test("a portion that shrank to fit goes back to its size when there is room", () => {
    const pot = change(open("30.t100-55.t109-55"), ...MORE_ROOM)
    assert.deepEqual(getGrams(pot).slice(1), [80, 80])
  })

  test("a portion with its size is one, even where the division would shrink it", () => {
    const pot = change(open("30.t100-80.t109-33"), ...MORE_ROOM)
    assert.equal(getGrams(pot)[1], 80)
  })

  test("each portion goes back to its own size", () => {
    const pot = change(open("1084.t100-800.t260-100"), { type: "add", food: CHICKEN })
    assert.deepEqual(getGrams(pot).slice(1), [80, 10])
  })

  test("a portion that somebody chose in a small pot keeps its size in a bigger one", () => {
    const pot = change(open("30.t3-10.t100-40.t109-24"), { type: "typeKcal", kcal: 300 })
    assert.deepEqual(getGrams(pot).slice(1), [40, 24])
  })

  for (const link of ["560.t100-1400.t109-700", "560.t100-1400.t109-700.t3-0"]) {
    test(`two portions that grew keep the proportion that somebody chose, at their size: ${link}`, () => {
      const pot = change(open(link), { type: "add", food: CHICKEN })
      assert.deepEqual(getGrams(pot).slice(1, 3), [110, 55])
    })
  }
})
