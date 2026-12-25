import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_GOALS, followSuggestion, type Goals, type MealSplit, planDay } from "./goals.ts"

const plan = (dailyKcal: number, split: MealSplit) =>
  planDay({ ...DEFAULT_GOALS, dailyKcal, split })

const typed = (lunch: number, dinner: number): MealSplit => ({ kind: "typed", lunch, dinner })

const roundAll = (grams: Record<string, number>) =>
  Object.fromEntries(Object.entries(grams).map(([name, value]) => [name, Math.round(value)]))

test("2,100 kcal with the suggested split gives the numbers of the goals page", () => {
  const { day, meals, suggestions, leftKcal, overKcal } = planDay(DEFAULT_GOALS)

  assert.deepEqual(day, { protein: 158, carbs: 236, fat: 58, fiber: 29 })
  assert.equal(meals.lunch.kcal, 650)
  assert.equal(meals.dinner.kcal, 650)
  assert.equal(meals.lunch.share, 650 / 2100)
  assert.equal(meals.dinner.share, 650 / 2100)
  assert.deepEqual(
    suggestions.map(({ meal, kcal, grams }) => ({ meal, kcal, grams: roundAll(grams) })),
    [
      { meal: "lunch", kcal: 650, grams: { protein: 49, carbs: 73, fat: 18, fiber: 9 } },
      { meal: "dinner", kcal: 650, grams: { protein: 49, carbs: 73, fat: 18, fiber: 9 } },
    ]
  )
  assert.equal(leftKcal, 800)
  assert.equal(overKcal, 0)
})

test("the defaults follow the suggestion for both meals, the macros and the fiber", () => {
  assert.deepEqual(DEFAULT_GOALS, {
    dailyKcal: 2100,
    split: { kind: "suggested", meals: "both" },
    macros: { kind: "preset", preset: "balanced" },
    fiber: { kind: "suggested" },
  } satisfies Goals)
})

test("the grams of a suggestion are the day's whole grams times its share, not rounded", () => {
  const [lunch] = plan(2100, typed(1050, 0)).suggestions
  assert.deepEqual(lunch?.grams, { protein: 79, carbs: 118, fat: 29, fiber: 14.5 })
})

test("the suggested calories of a meal follow the day, rounded to 10 kcal", () => {
  const { meals, leftKcal } = plan(1600, { kind: "suggested", meals: "both" })
  assert.equal(meals.lunch.kcal, 500)
  assert.equal(meals.dinner.kcal, 500)
  assert.equal(leftKcal, 600)
})

test("a suggested split for one meal leaves the other at 0", () => {
  const onlyLunch = plan(2100, { kind: "suggested", meals: "lunch" })
  assert.deepEqual([onlyLunch.meals.lunch.kcal, onlyLunch.meals.dinner.kcal], [650, 0])
  const onlyDinner = plan(2100, { kind: "suggested", meals: "dinner" })
  assert.deepEqual([onlyDinner.meals.lunch.kcal, onlyDinner.meals.dinner.kcal], [0, 650])
})

test("a meal at 0 has no suggestion, and its calories stay in the rest of the day", () => {
  const { suggestions, leftKcal, meals } = plan(2100, typed(650, 0))
  assert.deepEqual(
    suggestions.map(({ meal }) => meal),
    ["lunch"]
  )
  assert.equal(meals.dinner.share, 0)
  assert.equal(leftKcal, 1450)
})

test("with both meals at 0 the whole day is left", () => {
  const { suggestions, leftKcal, overKcal } = plan(2100, typed(0, 0))
  assert.deepEqual(suggestions, [])
  assert.equal(leftKcal, 2100)
  assert.equal(overKcal, 0)
})

test("meals over the day leave nothing and say by how much they go over", () => {
  const { leftKcal, overKcal } = plan(2100, typed(1300, 1000))
  assert.equal(leftKcal, 0)
  assert.equal(overKcal, 200)
})

test("one meal can pass the whole day", () => {
  assert.equal(plan(2000, typed(3000, 0)).meals.lunch.share, 1.5)
})

test("meals that use exactly the whole day leave nothing and are not over", () => {
  const { leftKcal, overKcal } = plan(2100, typed(1100, 1000))
  assert.equal(leftKcal, 0)
  assert.equal(overKcal, 0)
})

test("a day too small for a suggestion gives 0 to both meals", () => {
  const { meals, suggestions, leftKcal } = plan(10, { kind: "suggested", meals: "both" })
  assert.deepEqual([meals.lunch.kcal, meals.dinner.kcal], [0, 0])
  assert.deepEqual(suggestions, [])
  assert.equal(leftKcal, 10)
})

for (const { lunch, dinner, meals } of [
  { lunch: true, dinner: true, meals: "both" },
  { lunch: true, dinner: false, meals: "lunch" },
  { lunch: false, dinner: true, meals: "dinner" },
  { lunch: false, dinner: false, meals: "both" },
] as const) {
  test(`with lunch ${lunch ? "on" : "off"} and dinner ${dinner ? "on" : "off"}, the suggestion feeds ${meals}`, () => {
    assert.deepEqual(followSuggestion({ lunch, dinner }), { kind: "suggested", meals })
  })
}
