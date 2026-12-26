import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { Food, FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, type Goals, type MealSplit } from "./goals.ts"
import { addFood, changeKcal, type Pot, startPot, toggleLock } from "./pot.ts"
import { compareWithGoals, MARKER_PLACE, type PotComparison } from "./potGoals.ts"

function createFood(
  id: string,
  group: FoodGroup,
  values: Partial<Food["per100g"]>,
  isCookingFat = false
): Food {
  return {
    id,
    name: id,
    aliases: [],
    group,
    swatch: "rice",
    hasCookedVersion: false,
    isCookingFat,
    per100g: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, ...values },
  }
}

// Real foods, with the values of the dataset.
const CHICKEN = createFood("taco:410", "protein", { kcal: 159, protein: 32, fat: 2.5 })
const RICE = createFood("taco:3", "starch", {
  kcal: 128,
  protein: 2.5,
  carbs: 28.1,
  fat: 0.2,
  fiber: 1.6,
})
const BEANS = createFood("taco:561", "beans", {
  kcal: 76,
  protein: 4.8,
  carbs: 13.6,
  fat: 0.5,
  fiber: 8.5,
})
const BROCCOLI = createFood("taco:100", "vegetable", {
  kcal: 25,
  protein: 2.1,
  carbs: 4.4,
  fat: 0.5,
  fiber: 3.4,
})
const CARROT = createFood("taco:109", "vegetable", {
  kcal: 30,
  protein: 0.8,
  carbs: 6.7,
  fat: 0.2,
  fiber: 2.6,
})
const GROUND_BEEF = createFood("taco:326", "protein", { kcal: 212, protein: 26.7, fat: 10.9 })
const BACON = createFood("usda:10862", "fat", { kcal: 468, protein: 33.9, carbs: 1.7, fat: 35.1 })
const BUTTER = createFood("butter", "fat", { kcal: 726, fat: 82 }, true)
const OIL = createFood("taco:260", "fat", { kcal: 884, fat: 100 }, true)
const FIVE = [CHICKEN, RICE, BEANS, BROCCOLI, CARROT]

const FOODS = [...FIVE, GROUND_BEEF, BACON, BUTTER, OIL]
const CATALOG = new Map(FOODS.map((food) => [food.id, food]))

const typed = (lunch: number, dinner: number): MealSplit => ({ kind: "typed", lunch, dinner })
const withMeals = (split: MealSplit): Goals => ({ ...DEFAULT_GOALS, split })

const createPot = (kcal: number, foods: Food[]): Pot =>
  foods.reduce(addFood, { ...startPot(DEFAULT_GOALS), kcal })

const compare = (pot: Pot, goals: Goals | null = DEFAULT_GOALS) =>
  compareWithGoals(pot, goals, CATALOG)

/** 100 g of a food with these nutrients, and goals that suggest these grams for its calories. */
function comparePlate(
  nutrients: Partial<Food["per100g"]>,
  goal = { protein: 50, fat: 19, fiber: 9 }
) {
  const plate = createFood("plate", "dish", { kcal: 650, ...nutrients })
  return compareWithGoals(
    createPot(650, [plate]),
    {
      dailyKcal: 650,
      split: typed(650, 0),
      macros: { kind: "typed", protein: goal.protein, carbs: 0, fat: goal.fat },
      fiber: { kind: "typed", grams: goal.fiber },
    },
    CATALOG
  )
}

const toPercent = (filled = Number.NaN) => Math.round(filled * 100)

describe("the bars", () => {
  test("are full at one and a half times the suggestion", () => {
    const bars = comparePlate({ protein: 53, fat: 4.5, fiber: 14.6 }).bars
    assert.equal(toPercent(bars.protein?.filled), 71)
    assert.equal(toPercent(bars.fat?.filled), 16)
    assert.equal(bars.fiber?.filled, 1)
  })

  test("reach the marker at the suggestion, and stop at the end at twice as much", () => {
    const bars = comparePlate({ protein: 50, fat: 38 }).bars
    assert.equal(bars.protein?.filled, MARKER_PLACE)
    assert.equal(bars.fat?.filled, 1)
    assert.equal(bars.fiber?.filled, 0)
  })

  test("do not exist for a suggestion that rounds to 0 g", () => {
    const bars = comparePlate({ protein: 53, carbs: 20 }, { protein: 1, fat: 19, fiber: 0 }).bars
    assert.equal(bars.protein?.goal, 1)
    assert.equal(bars.carbs, undefined)
    assert.equal(bars.fiber, undefined)
    // 0.46 g for these calories.
    const small = compare(createPot(33, [RICE]))
    assert.equal(small.bars.fiber, undefined)
  })

  test("follow the calories of the pot", () => {
    const goals = withMeals(typed(700, 500))
    const pot = createPot(700, [CHICKEN, RICE, BEANS])
    const getProtein = (current: Pot) =>
      Math.round(compare(current, goals).bars.protein?.goal ?? Number.NaN)
    assert.equal(getProtein(pot), 53)
    assert.equal(getProtein(changeKcal(pot, 500).pot), 38)
  })

  test("follow new goals, on a pot that stays the same", () => {
    const pot = createPot(650, FIVE)
    const before = compare(pot).bars.protein
    const after = compare(pot, {
      ...DEFAULT_GOALS,
      macros: { kind: "preset", preset: "moreProtein" },
    }).bars.protein
    assert.equal(Math.round(before?.goal ?? 0), 49)
    assert.equal(Math.round(after?.goal ?? 0), 65)
    assert.ok((after?.filled ?? 1) < (before?.filled ?? 0))
  })
})

const getKcal = (kcal: number, split: MealSplit) =>
  compare(createPot(kcal, []), withMeals(split)).kcal

describe("the calories of the goals", () => {
  test("are there only when the pot has others", () => {
    const suggested: MealSplit = { kind: "suggested", meals: "both" }
    assert.equal(getKcal(650, suggested), undefined)
    assert.deepEqual(getKcal(800, suggested), { kind: "one", kcal: 650 })
  })

  test("are one value with one meal, or with two equal ones", () => {
    for (const split of [typed(600, 0), typed(0, 600), typed(600, 600)]) {
      assert.equal(getKcal(600, split), undefined)
      assert.deepEqual(getKcal(650, split), { kind: "one", kcal: 600 })
    }
  })

  test("are always there when the two meals differ", () => {
    for (const kcal of [700, 500, 650]) {
      assert.deepEqual(getKcal(kcal, typed(700, 500)), { kind: "perMeal", lunch: 700, dinner: 500 })
    }
  })
})

test("goals without a meal have bars and no calories to mention", () => {
  const pot = createPot(650, FIVE)
  const { kcal, bars } = compare(pot, withMeals(typed(0, 0)))
  assert.equal(kcal, undefined)
  assert.deepEqual(bars, compare(pot).bars)
})

describe("without saved goals", () => {
  test("the pot is next to the default ones", () => {
    const pot = createPot(650, [RICE])
    const { bars, oil } = compare(pot, null)
    assert.deepEqual(bars, compare(pot).bars)
    assert.deepEqual(oil, { kind: "ask", food: OIL, grams: 10 })
  })

  test("the calories are always the default ones of the day", () => {
    for (const kcal of [650, 800]) {
      assert.deepEqual(compare(createPot(kcal, []), null).kcal, {
        kind: "default",
        dailyKcal: 2100,
      })
    }
  })
})

/** The offer, or undefined when nothing is asked. */
const getOil = (pot: Pot, goals = DEFAULT_GOALS) => getOffer(compare(pot, goals))
const getOffer = ({ oil }: PotComparison) => (oil?.kind === "ask" ? oil : undefined)

describe("the oil", () => {
  test("is offered from the first food, with what it would get", () => {
    assert.deepEqual(getOil(createPot(650, [RICE])), { kind: "ask", food: OIL, grams: 10 })
    // 4.5 g of fat for a suggestion of 18.6.
    assert.equal(getOil(createPot(675, FIVE))?.food, OIL)
  })

  test("is offered when it would get 10 g after rounding", () => {
    const pot = createPot(130, FIVE)
    assert.notEqual(addFood(pot, OIL).foods[0]?.grams, 10)
    assert.equal(getOil(pot)?.grams, 10)
  })

  test("is not offered with half of the suggested fat or more", () => {
    assert.equal(getOffer(comparePlate({ fat: 9.4 }))?.food, OIL)
    assert.equal(comparePlate({ fat: 9.5 }).oil, undefined)
    assert.equal(getOil(createPot(650, [GROUND_BEEF, RICE, BEANS, BROCCOLI])), undefined)
  })

  test("is not offered with another cooking fat in the pot, not even at 0 g", () => {
    const pot = createPot(2000, [RICE, BUTTER])
    assert.equal(getOil(pot), undefined)
    const foods = pot.foods.map((item) =>
      item.food.id === BUTTER.id ? { ...item, grams: 0, base: 0, moved: true } : item
    )
    assert.equal(getOil({ ...pot, foods }), undefined)
  })

  test("is offered with bacon, which is not what people cook with", () => {
    assert.equal(getOil(createPot(650, [RICE, BACON]))?.food, OIL)
  })

  test("is not offered when it would get another amount", () => {
    const pot = createPot(650, [CHICKEN, RICE])
    const locked = [CHICKEN, RICE].reduce((current, { id }) => toggleLock(current, id), pot)
    assert.equal(getOil(locked), undefined)
    // The portions grow together when no main food takes the rest.
    assert.equal(getOil(createPot(650, [CARROT])), undefined)
    // It would get 7 g.
    assert.equal(getOil(createPot(60, [CHICKEN, RICE])), undefined)
  })

  test("is not offered to an empty pot, not even where it would get 10 g", () => {
    assert.equal(getOil(createPot(650, [])), undefined)
    assert.equal(getOil(createPot(88, [])), undefined)
  })

  test("needs to be in the catalog", () => {
    const catalog = new Map([[RICE.id, RICE]])
    assert.equal(compareWithGoals(createPot(650, [RICE]), DEFAULT_GOALS, catalog).oil, undefined)
  })
})

/** Rice with this much of a fat. */
const withFat = (food: Food, grams: number): Pot => {
  const pot = createPot(2000, [RICE, food])
  return {
    ...pot,
    foods: pot.foods.map((item) => (item.food.id === food.id ? { ...item, grams } : item)),
  }
}

describe("the olive oil in the pot", () => {
  test("is counted with its whole grams, whatever the fat of the pot", () => {
    for (const goals of [DEFAULT_GOALS, null]) {
      assert.deepEqual(compare(withFat(OIL, 10), goals).oil, { kind: "counted", grams: 10 })
      assert.deepEqual(compare(withFat(OIL, 99.6), goals).oil, { kind: "counted", grams: 100 })
    }
    assert.deepEqual(compare(withFat(OIL, 1)).oil, { kind: "counted", grams: 1 })
  })

  test("is counted even when it is not in the catalog", () => {
    const { oil } = compareWithGoals(withFat(OIL, 10), DEFAULT_GOALS, new Map())
    assert.deepEqual(oil, { kind: "counted", grams: 10 })
  })

  test("is neither counted nor asked about at what the list shows as 0 g", () => {
    for (const grams of [0, 0.4]) assert.equal(compare(withFat(OIL, grams)).oil, undefined)
  })

  test("is not counted for another fat", () => {
    assert.equal(compare(withFat(BUTTER, 10)).oil, undefined)
  })
})
