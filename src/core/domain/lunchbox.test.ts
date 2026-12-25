import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, type Goals } from "./goals.ts"
import {
  cleanName,
  copyLunchbox,
  getShownTotals,
  type Lunchbox,
  MAX_NAME_LENGTH,
  suggestMeal,
} from "./lunchbox.ts"
import { getTotals, type Ingredient, type Pot, startPot } from "./pot.ts"
import { editPot, type PotEdit, type PotEditor } from "./potEditor.ts"

const createFood = (
  id: string,
  group: FoodGroup,
  [kcal, protein, carbs, fat, fiber]: [number, number, number, number, number | null]
): Ingredient => ({ id, group, per100g: { kcal, protein, carbs, fat, fiber } })

const CHICKEN = createFood("chicken", "protein", [159, 32, 0, 2.5, 0])
const RICE = createFood("rice", "starch", [128, 2.5, 28.1, 0.2, 1.6])
const BEANS = createFood("beans", "beans", [76, 4.8, 13.6, 0.5, 8.5])

function build(...edits: PotEdit[]): Pot {
  const start: PotEditor = {
    draft: { pot: startPot(null), kcalTyped: false },
    past: [],
    changed: false,
    unreadable: false,
  }
  return edits.reduce((editor: PotEditor, edit) => editPot(editor, edit, null), start).draft.pot
}

const typeKcal = (kcal: number): PotEdit => ({ type: "typeKcal", kcal })
const add = (food: Ingredient): PotEdit => ({ type: "add", food })
const lock = ({ id }: Ingredient): PotEdit => ({ type: "toggleLock", id })
const withMeals = (lunch: number, dinner: number): Goals => ({
  ...DEFAULT_GOALS,
  split: { kind: "typed", lunch, dinner },
})
const THREE = [typeKcal(560), add(CHICKEN), add(RICE), add(BEANS)]

describe("the name", () => {
  for (const [typed, name] of [
    ["Frango com arroz", "Frango com arroz"],
    ["  Frango  com arroz\t", "Frango  com arroz"],
    ["", undefined],
    ["   ", undefined],
  ] as const) {
    test(`"${typed}" is ${name ? `"${name}"` : "not a name"}`, () => {
      assert.equal(cleanName(typed), name)
    })
  }
})

describe("the meal that the pot suggests", () => {
  for (const { name, kcal, goals, meal } of [
    { name: "no goals", kcal: 650, goals: null, meal: "lunch" },
    { name: "the same calories in both", kcal: 650, goals: DEFAULT_GOALS, meal: "lunch" },
    { name: "the calories of lunch", kcal: 700, goals: withMeals(700, 500), meal: "lunch" },
    { name: "the calories of dinner", kcal: 500, goals: withMeals(700, 500), meal: "dinner" },
    { name: "other calories", kcal: 600, goals: withMeals(700, 500), meal: "lunch" },
    { name: "only lunch", kcal: 500, goals: withMeals(700, 0), meal: "lunch" },
    { name: "only dinner", kcal: 900, goals: withMeals(0, 500), meal: "dinner" },
    { name: "no meal", kcal: 650, goals: withMeals(0, 0), meal: "lunch" },
  ] as const) {
    test(`${name}: ${meal}`, () => {
      assert.equal(suggestMeal(kcal, goals), meal)
    })
  }
})

describe("the totals people see", () => {
  test("have the typed calories, and not the 561 of the rounded grams", () => {
    const pot = build(...THREE)
    assert.equal(Math.round(getTotals(pot.foods).kcal), 561)
    assert.deepEqual(getShownTotals(pot), { ...getTotals(pot.foods), kcal: 560 })
    assert.equal(getShownTotals(pot).grams, 471)
  })

  test("have the calories of the foods when they do not reach the typed ones", () => {
    const pot = build(...THREE, lock(CHICKEN), lock(RICE), lock(BEANS), typeKcal(800))
    assert.equal(pot.kcal, 800)
    assert.equal(Math.round(getShownTotals(pot).kcal), 561)
  })

  test("a food at 0 g adds nothing", () => {
    const pot = build(...THREE, { type: "typeGrams", id: "chicken", grams: 400 })
    assert.equal(pot.foods.length, 3)
    assert.equal(getShownTotals(pot).grams, 352)
    assert.equal(getShownTotals(pot).kcal, 560)
  })
})

describe("a copy", () => {
  const LUNCHBOX: Lunchbox = {
    id: "first",
    name: "Frango com arroz",
    meal: "any",
    savedAt: "2026-12-01T12:00:00.000Z",
    lastUsedAt: "2026-12-20T12:00:00.000Z",
    pot: {
      kcal: 560,
      kcalTyped: true,
      proteinPerKcal: 0.075,
      foods: [{ id: "rice", grams: 100.4, locked: true, moved: true, base: 200 }],
    },
  }
  const copy = (name: string) =>
    copyLunchbox(
      { ...LUNCHBOX, name },
      {
        id: "second",
        now: new Date("2026-12-25T12:00:00.000Z"),
        format: (original) => `${original} (cópia)`,
      }
    )

  test("has the whole pot and the meal, is saved now and was never used", () => {
    assert.deepEqual(copy(LUNCHBOX.name), {
      ...LUNCHBOX,
      id: "second",
      name: "Frango com arroz (cópia)",
      savedAt: "2026-12-25T12:00:00.000Z",
      lastUsedAt: null,
    })
  })

  for (const [what, name, expected] of [
    ["of 52 letters fits whole", "a".repeat(52), `${"a".repeat(52)} (cópia)`],
    ["of 53 letters loses one", "a".repeat(53), `${"a".repeat(52)} (cópia)`],
    ["of 60 letters loses 8", "a".repeat(60), `${"a".repeat(52)} (cópia)`],
    [
      "loses the space at the cut",
      `${"a".repeat(51)} ${"b".repeat(8)}`,
      `${"a".repeat(51)} (cópia)`,
    ],
    // An emoji has two units, and half of one is not a letter.
    ["never has half an emoji", `${"a".repeat(51)}🍚${"b".repeat(7)}`, `${"a".repeat(51)} (cópia)`],
  ] as const) {
    test(`with a name ${what}`, () => {
      const copied = copy(name).name
      assert.equal(copied, expected)
      assert.ok(copied.length <= MAX_NAME_LENGTH)
    })
  }
})
