import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DEFAULT_GOALS,
  findMacroGap,
  fitMacros,
  followSuggestion,
  getDayGrams,
  getMacroKcal,
  getMacroShares,
  getProteinPerKcal,
  type Goals,
  type MacroGrams,
  type MacroPreset,
  type MealSplit,
  planDay,
  suggestGrams,
} from "./goals.ts"

const PRESETS: MacroPreset[] = ["balanced", "moreProtein", "fewerCarbs"]
const TYPED: MacroGrams = { protein: 160, carbs: 240, fat: 60 }
const NOTHING: MacroGrams = { protein: 0, carbs: 0, fat: 0 }

const plan = (dailyKcal: number, split: MealSplit) =>
  planDay({ ...DEFAULT_GOALS, dailyKcal, split })

const typed = (lunch: number, dinner: number): MealSplit => ({ kind: "typed", lunch, dinner })

const roundAll = (grams: Record<string, number>) =>
  Object.fromEntries(Object.entries(grams).map(([name, value]) => [name, Math.round(value)]))

test("2100 kcal with the suggested split gives the numbers of the goals page", () => {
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

for (const [preset, grams] of [
  ["balanced", { protein: 158, carbs: 236, fat: 58 }],
  ["moreProtein", { protein: 210, carbs: 184, fat: 58 }],
  ["fewerCarbs", { protein: 184, carbs: 131, fat: 93 }],
] as const) {
  test(`at 2100 kcal the option ${preset} gives the grams of the table`, () => {
    const day = getDayGrams({ ...DEFAULT_GOALS, macros: { kind: "preset", preset } })
    assert.deepEqual(day, { ...grams, fiber: 29 })
  })
}

test("typed macros and fiber ignore the calories of the day", () => {
  const goals = {
    macros: { kind: "typed", ...TYPED },
    fiber: { kind: "typed", grams: 35 },
  } as const
  assert.deepEqual(getDayGrams({ dailyKcal: 2100, ...goals }), { ...TYPED, fiber: 35 })
  assert.deepEqual(getDayGrams({ dailyKcal: 1000, ...goals }), { ...TYPED, fiber: 35 })
})

test("the suggestions follow typed macros and fiber", () => {
  const [lunch] = planDay({
    dailyKcal: 2100,
    split: typed(650, 0),
    macros: { kind: "typed", ...TYPED },
    fiber: { kind: "typed", grams: 42 },
  }).suggestions
  assert.ok(lunch)
  const { protein, carbs, fat, fiber } = lunch.grams
  assert.deepEqual(
    [protein, carbs, fat, fiber].map((grams) => grams.toFixed(1)),
    ["49.5", "74.3", "18.6", "13.0"]
  )
})

test("a gram of fat has more calories than one of protein or carbs", () => {
  assert.equal(getMacroKcal("protein", 160), 640)
  assert.equal(getMacroKcal("carbs", 240), 960)
  assert.equal(getMacroKcal("fat", 60), 540)
})

test("the share of a macro is its part of the calories of the three", () => {
  assert.deepEqual(getMacroShares(TYPED), {
    protein: 640 / 2140,
    carbs: 960 / 2140,
    fat: 540 / 2140,
  })
})

test("macros with no calories have shares of 0", () => {
  assert.deepEqual(getMacroShares(NOTHING), { protein: 0, carbs: 0, fat: 0 })
})

test("the gap says what the macros add up to and how far that is from the day", () => {
  assert.deepEqual(findMacroGap(TYPED, 2100), { totalKcal: 2140, diffKcal: 40 })
  assert.deepEqual(findMacroGap(TYPED, 2200), { totalKcal: 2140, diffKcal: -60 })
  assert.deepEqual(findMacroGap(NOTHING, 2100), { totalKcal: 0, diffKcal: -2100 })
})

test("a difference of up to 10 kcal is no gap, on both sides", () => {
  assert.equal(findMacroGap(TYPED, 2130), undefined)
  assert.equal(findMacroGap(TYPED, 2150), undefined)
  assert.equal(findMacroGap(TYPED, 2129)?.diffKcal, 11)
  assert.equal(findMacroGap(TYPED, 2151)?.diffKcal, -11)
})

test("fitting scales the three macros to the day and leaves no gap", () => {
  const fitted = fitMacros(TYPED, 2100)
  assert.deepEqual(fitted, { protein: 157, carbs: 236, fat: 59 })
  assert.equal(findMacroGap(fitted, 2100), undefined)
})

test("a macro at 0 stays at 0 after fitting", () => {
  assert.deepEqual(fitMacros({ protein: 100, carbs: 100, fat: 0 }, 1600), {
    protein: 200,
    carbs: 200,
    fat: 0,
  })
})

test("no option has a gap, whatever the goal", () => {
  for (let dailyKcal = 1; dailyKcal <= 10_000; dailyKcal += 1) {
    for (const preset of PRESETS) {
      const day = getDayGrams({ ...DEFAULT_GOALS, dailyKcal, macros: { kind: "preset", preset } })
      assert.equal(findMacroGap(day, dailyKcal), undefined, `${preset} at ${dailyKcal}`)
    }
  }
})

for (const [preset, proteinPerKcal] of [
  ["balanced", 0.075],
  ["moreProtein", 0.1],
  ["fewerCarbs", 0.0875],
] as const) {
  test(`the option ${preset} asks for ${proteinPerKcal} g of protein per kcal, whatever the day`, () => {
    for (const dailyKcal of [2100, 1999]) {
      assert.equal(
        getProteinPerKcal({ dailyKcal, macros: { kind: "preset", preset } }),
        proteinPerKcal
      )
    }
  })
}

test("typed protein is divided by the calories of the day", () => {
  assert.equal(getProteinPerKcal({ dailyKcal: 2000, macros: { kind: "typed", ...TYPED } }), 0.08)
})

test("the suggestion for any calories is their part of the day, not rounded", () => {
  const day = { protein: 158, carbs: 236, fat: 58, fiber: 29 }
  for (const kcal of [700, 500]) {
    const grams = suggestGrams(DEFAULT_GOALS, kcal)
    assert.deepEqual(
      grams,
      Object.fromEntries(Object.entries(day).map(([name, value]) => [name, value * (kcal / 2100)]))
    )
  }
  assert.equal(Math.round(suggestGrams(DEFAULT_GOALS, 700).protein), 53)
  assert.equal(Math.round(suggestGrams(DEFAULT_GOALS, 500).protein), 38)
})

test("a meal of the day plan has the suggestion for its calories", () => {
  const goals: Goals = { ...DEFAULT_GOALS, split: typed(700, 500) }
  const { suggestions } = planDay(goals)
  assert.deepEqual(
    suggestions.map(({ grams }) => grams),
    [suggestGrams(goals, 700), suggestGrams(goals, 500)]
  )
})
