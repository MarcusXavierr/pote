import assert from "node:assert/strict"
import { test } from "node:test"
import type { FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, type Goals, type MacroPreset } from "./goals.ts"
import {
  addFood,
  changeGrams,
  changeKcal,
  getGramsRange,
  getTotals,
  type Ingredient,
  type Pot,
  reachesKcal,
  removeFood,
  startPot,
  toggleLock,
} from "./pot.ts"

type Values = Partial<Ingredient["per100g"]>

const createFood = (id: string, group: FoodGroup, values: Values): Ingredient => ({
  id,
  group,
  per100g: { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, ...values },
})

const CHICKEN = createFood("chicken", "protein", { kcal: 159, protein: 32, fat: 2.5 })
const RICE = createFood("rice", "starch", {
  kcal: 128,
  protein: 2.5,
  carbs: 28.1,
  fat: 0.2,
  fiber: 1.6,
})
const BEANS = createFood("beans", "beans", {
  kcal: 77,
  protein: 4.5,
  carbs: 14,
  fat: 0.5,
  fiber: 8.4,
})
const BROCCOLI = createFood("broccoli", "vegetable", { kcal: 25, protein: 2.1 })
const CARROT = createFood("carrot", "vegetable", { kcal: 30, protein: 0.8 })
const OIL = createFood("oil", "fat", { kcal: 884 })
const PASTA = createFood("pasta", "starch", { kcal: 157, protein: 5.8 })
const LENTILS = createFood("lentils", "beans", { kcal: 93, protein: 6.3 })
const STEW = createFood("stew", "dish", { kcal: 117, protein: 8.7 })
const SALT = createFood("salt", "sauce", {})
const FIVE = [CHICKEN, RICE, BEANS, BROCCOLI, CARROT]

const createGoals = (lunch: number, dinner = 0, preset: MacroPreset = "balanced"): Goals => ({
  ...DEFAULT_GOALS,
  split: { kind: "typed", lunch, dinner },
  macros: { kind: "preset", preset },
})

const createPot = (kcal: number, foods: Ingredient[], preset?: MacroPreset) =>
  foods.reduce(addFood, startPot(createGoals(kcal, 0, preset)))

/** The grams people see. */
const show = (pot: Pot) =>
  Object.fromEntries(pot.foods.map(({ food, grams }) => [food.id, Math.round(grams)]))

const getEachKcal = (pot: Pot) =>
  Object.fromEntries(pot.foods.map(({ food, grams }) => [food.id, grams * food.per100g.kcal]))

/** Types each amount in turn. It must work. */
const type = (pot: Pot, { id }: Ingredient, ...amounts: number[]) =>
  amounts.reduce((current, grams) => {
    const { pot: next, problem } = changeGrams(current, id, grams)
    assert.equal(problem, undefined)
    return next
  }, pot)

const lock = (pot: Pot, ...foods: Ingredient[]) =>
  foods.reduce((current, { id }) => toggleLock(current, id), pot)

const range = (from: number, to: number, step: number) =>
  Array.from({ length: (to - from) / step + 1 }, (_, index) => from + index * step)

const showTotals = ({ foods }: Pot) => {
  const { kcal, protein } = getTotals(foods)
  return [Math.round(kcal), Math.round(protein)]
}

test("a pot starts empty, with the calories of lunch, or of dinner when there is no lunch", () => {
  assert.deepEqual(startPot(createGoals(560, 700)), { kcal: 560, proteinPerKcal: 0.075, foods: [] })
  assert.equal(startPot(createGoals(0, 700)).kcal, 700)
})

test("without goals, or with both meals at 0, a pot starts with 650 kcal", () => {
  assert.deepEqual(startPot(null), { kcal: 650, proteinPerKcal: 0.075, foods: [] })
  assert.deepEqual(startPot(createGoals(0, 0, "moreProtein")), {
    kcal: 650,
    proteinPerKcal: 0.1,
    foods: [],
  })
})

test("the balanced goals divide 560 kcal as in the table", () => {
  const pot = createPot(560, FIVE)
  assert.deepEqual(show(pot), { chicken: 90, rice: 219, beans: 121, broccoli: 80, carrot: 80 })
  assert.deepEqual(showTotals(pot), [561, 42])
})

test("goals with more protein give more chicken", () => {
  const pot = createPot(560, FIVE, "moreProtein")
  assert.deepEqual(show(pot), { chicken: 141, rice: 171, beans: 95, broccoli: 80, carrot: 80 })
  assert.deepEqual(showTotals(pot), [560, 56])
})

test("chicken takes what rice and beans leave when they are not in the pot", () => {
  const pot = createPot(560, [CHICKEN, BROCCOLI])
  assert.deepEqual(show(pot), { chicken: 340, broccoli: 80 })
  assert.deepEqual(showTotals(pot), [561, 110])
})

test("rice and beans take everything when no food is a protein", () => {
  assert.deepEqual(show(createPot(560, [RICE, BEANS])), { rice: 328, beans: 182 })
  assert.deepEqual(show(createPot(560, [BEANS])), { beans: 727 })
})

test("only vegetables grow until they reach the calories", () => {
  const pot = createPot(560, [BROCCOLI])
  assert.deepEqual(show(pot), { broccoli: 2240 })
  assert.deepEqual(showTotals(pot), [560, 47])
  assert.deepEqual(show(createPot(560, [BROCCOLI, CARROT])), { broccoli: 1018, carrot: 1018 })
})

test("the newest food comes first, and the order they enter does not change the grams", () => {
  const pot = createPot(560, FIVE)
  assert.deepEqual(
    pot.foods.map(({ food }) => food.id),
    ["carrot", "broccoli", "beans", "rice", "chicken"]
  )
  assert.deepEqual(show(createPot(560, FIVE.toReversed())), show(pot))
})

test("four vegetables share 240 g", () => {
  const more = ["kale", "pumpkin"].map((id) => createFood(id, "vegetable", { kcal: 30 }))
  const { broccoli, carrot, kale, pumpkin } = show(createPot(560, [...FIVE, ...more]))
  assert.deepEqual([broccoli, carrot, kale, pumpkin], [60, 60, 60, 60])
})

for (const [group, grams] of [
  ["fat", 10],
  ["sauce", 15],
  ["nuts", 15],
  ["cheese", 30],
  ["sweet", 20],
  ["fruit", 100],
  ["drink", 200],
] as const) {
  test(`a food of the group ${group} gets ${grams} g`, () => {
    const extra = createFood("extra", group, { kcal: 40 })
    assert.equal(show(createPot(560, [...FIVE, extra])).extra, grams)
  })
}

test("fixed portions that do not fit shrink by the same factor", () => {
  const pot = createPot(22, FIVE)
  assert.deepEqual(show(pot), { chicken: 0, rice: 0, beans: 0, broccoli: 40, carrot: 40 })
})

test("two foods of the same group share its calories equally", () => {
  for (const [foods, ratio] of [
    [[CHICKEN, RICE, PASTA, BEANS], 3 / 2],
    [[CHICKEN, RICE, PASTA, BEANS, LENTILS], 3],
  ] as const) {
    const { rice, pasta, beans } = getEachKcal(createPot(560, [...foods]))
    assert.ok(rice && pasta && beans)
    assert.ok(Math.abs(pasta / rice - 1) < 1e-9)
    assert.ok(Math.abs(rice / beans - ratio) < 1e-9)
  }
})

test("two proteins and a dish share their calories equally", () => {
  const egg = createFood("egg", "protein", { kcal: 146, protein: 13.3 })
  const each = getEachKcal(createPot(560, [CHICKEN, egg, STEW, RICE]))
  assert.ok(each.chicken && each.egg && each.stew)
  assert.ok(Math.abs(each.egg / each.chicken - 1) < 1e-9)
  assert.ok(Math.abs(each.stew / each.chicken - 1) < 1e-9)
})

test("a mixed dish counts as a protein food", () => {
  assert.deepEqual(show(createPot(560, [STEW, RICE])), { stew: 359, rice: 109 })
  assert.deepEqual(show(createPot(560, [STEW, RICE, CHICKEN])), {
    stew: 112,
    rice: 232,
    chicken: 83,
  })
})

test("protein foods never pass 75% of the calories when rice or beans can share them", () => {
  const sausage = createFood("sausage", "protein", { kcal: 400, protein: 12 })
  assert.deepEqual(show(createPot(560, [sausage, RICE])), { sausage: 105, rice: 109 })
})

test("protein foods get at least 20% of the calories", () => {
  // The beans alone already pass the protein of the goals.
  const soy = createFood("soy", "beans", { kcal: 100, protein: 12 })
  assert.deepEqual(show(createPot(500, [CHICKEN, soy])), { chicken: 63, soy: 400 })
})

test("protein foods with no more protein than the others get 20% of the calories", () => {
  for (const protein of [1, 2.5]) {
    const bacon = createFood("bacon", "protein", { kcal: 128, protein })
    assert.deepEqual(show(createPot(640, [bacon, RICE])), { bacon: 100, rice: 400 })
  }
  // The soy alone passes the protein of the goals, and more ham would bring the pot closer to them.
  const soy = createFood("soy", "beans", { kcal: 100, protein: 12 })
  const ham = createFood("ham", "protein", { kcal: 100, protein: 5 })
  assert.deepEqual(show(createPot(500, [ham, soy])), { ham: 100, soy: 400 })
})

test("a food with no calories gets its portion, and the others make the calories", () => {
  assert.deepEqual(show(createPot(560, [CHICKEN, SALT])), { chicken: 352, salt: 15 })
  assert.deepEqual(show(createPot(560, [BROCCOLI, SALT])), { broccoli: 2240, salt: 15 })
  assert.deepEqual(show(createPot(560, [SALT])), { salt: 15 })
})

test("the totals add up the rounded grams", () => {
  const totals = getTotals([
    { food: RICE, grams: 99.6 },
    { food: BEANS, grams: 200.4 },
  ])
  const { grams, fiberIncomplete, ...nutrients } = totals
  assert.equal(grams, 300)
  assert.equal(fiberIncomplete, false)
  assert.deepEqual(
    Object.entries(nutrients).map(([name, value]) => [name, value.toFixed(1)]),
    [
      ["kcal", "282.0"],
      ["protein", "11.5"],
      ["carbs", "56.1"],
      ["fat", "1.2"],
      ["fiber", "18.4"],
    ]
  )
})

test("fiber that nobody measured counts as zero and marks the total, from 1 g of the food", () => {
  const unknown = createFood("unknown", "sauce", { fiber: null })
  const getFiber = (grams: number) => {
    const { fiber, fiberIncomplete } = getTotals([
      { food: RICE, grams: 100 },
      { food: unknown, grams },
    ])
    return [fiber, fiberIncomplete]
  }
  assert.deepEqual(getFiber(1), [1.6, true])
  assert.deepEqual(getFiber(0.4), [1.6, false])
})

test("an empty pot has nothing of each nutrient", () => {
  assert.deepEqual(getTotals([]), {
    grams: 0,
    kcal: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    fiberIncomplete: false,
  })
})

const BALANCED = createPot(560, FIVE)
const SQUEEZED = changeGrams(BALANCED, "chicken", 400).pot

test("rice and beans take the rest when the chicken changes, and vegetables keep theirs", () => {
  const pot = type(BALANCED, CHICKEN, 150)
  assert.deepEqual(show(pot), { chicken: 150, rice: 163, beans: 90, broccoli: 80, carrot: 80 })
  assert.deepEqual(showTotals(pot), [560, 58])
})

test("a locked food keeps its grams when another changes", () => {
  const pot = type(lock(BALANCED, RICE), CHICKEN, 105)
  assert.deepEqual(show(pot), { chicken: 105, rice: 219, beans: 89, broccoli: 80, carrot: 80 })
  assert.deepEqual(showTotals(pot), [560, 45])
})

test("more than fits gives the food its maximum, zeroes the others, and says so", () => {
  const { pot, problem } = changeGrams(BALANCED, "chicken", 400)
  assert.equal(problem, "tooMuch")
  assert.deepEqual(show(pot), { chicken: 352, rice: 0, beans: 0, broccoli: 0, carrot: 0 })
  assert.deepEqual(showTotals(pot), [560, 113])

  const vegetable = changeGrams(BALANCED, "broccoli", 3000)
  assert.equal(vegetable.problem, "tooMuch")
  assert.deepEqual(show(vegetable.pot), {
    chicken: 0,
    rice: 0,
    beans: 0,
    broccoli: 2240,
    carrot: 0,
  })
})

test("the maximum is what fits, rounded, and typing it is not too much", () => {
  assert.deepEqual(getGramsRange(BALANCED, "chicken"), { min: 0, max: 352 })
  type(BALANCED, CHICKEN, 352)
  // 560 / 1.65 is 339.39 and 560 / 1.63 is 343.56.
  for (const [kcal, max] of [
    [165, 339],
    [163, 344],
  ] as const) {
    const meat = createFood("meat", "protein", { kcal, protein: 30 })
    const pot = createPot(560, [meat, RICE])
    assert.equal(getGramsRange(pot, "meat").max, max)
    assert.equal(show(type(pot, meat, max)).meat, max)
    assert.equal(changeGrams(pot, "meat", max + 1).problem, "tooMuch")
  }
})

test("the maximum leaves room for the locked foods", () => {
  const pot = lock(BALANCED, RICE)
  assert.deepEqual(getGramsRange(pot, "chicken"), { min: 0, max: 176 })
  const { chicken, rice, beans } = show(changeGrams(pot, "chicken", 177).pot)
  assert.deepEqual([chicken, rice, beans], [176, 219, 0])
})

test("the maximum is never less than the food has, even when a locked one rounds up", () => {
  // The chicken leaves 0.58 g of oil, which counts as 1 g once locked and would leave only 347 g.
  const pot = lock(type(createPot(560, [CHICKEN, RICE, OIL]), CHICKEN, 349), OIL)
  assert.deepEqual(show(pot), { chicken: 349, rice: 0, oil: 1 })
  assert.deepEqual(getGramsRange(pot, "chicken"), { min: 0, max: 349 })
})

test("1 g more or less than the division gives is kept, even when many foods share it", () => {
  const pot = createPot(560, [CHICKEN, RICE, PASTA, BEANS, LENTILS])
  const { chicken = 0 } = show(pot)
  for (const grams of [chicken - 1, chicken + 1]) {
    assert.equal(show(type(pot, CHICKEN, grams)).chicken, grams)
  }
})

test("typing the grams a food already has changes nothing", () => {
  assert.equal(changeGrams(BALANCED, "chicken", 90).pot, BALANCED)
})

test("a food that is not in the pot changes nothing", () => {
  assert.deepEqual(changeGrams(BALANCED, "oil", 10), { pot: BALANCED })
  assert.deepEqual(getGramsRange(BALANCED, "oil"), { min: 0, max: 0 })
})

for (const [name, top] of [
  ["up to 150 g", 150],
  ["past the maximum", 400],
] as const) {
  test(`chicken ${name} and back, 5 g at a time, restores every food`, () => {
    let pot = BALANCED
    for (const grams of [...range(95, top, 5), ...range(90, top - 5, 5).toReversed()]) {
      pot = changeGrams(pot, "chicken", grams).pot
    }
    assert.deepEqual(pot, BALANCED)
  })
}

test("the foods at 0 g come back when the big one goes down", () => {
  assert.deepEqual(show(type(SQUEEZED, CHICKEN, 150)), show(type(BALANCED, CHICKEN, 150)))
  assert.deepEqual(show(type(SQUEEZED, RICE, 50)), {
    chicken: 244,
    rice: 50,
    beans: 84,
    broccoli: 80,
    carrot: 80,
  })
})

test("the foods at 0 g also come back when a vegetable returns to its portion", () => {
  assert.deepEqual(show(type(SQUEEZED, BROCCOLI, 80)), {
    chicken: 195,
    rice: 121,
    beans: 67,
    broccoli: 80,
    carrot: 80,
  })
  const locked = lock(SQUEEZED, RICE)
  assert.equal(show(type(locked, BROCCOLI, 80)).rice, 0)
})

test("going back restores the others, even when a locked food would change the division", () => {
  // A new division would now give 22 g of sausage and 456 g of beans.
  const sausage = createFood("sausage", "protein", { kcal: 400, protein: 12 })
  const pot = lock(createPot(560, [sausage, RICE, BEANS, BROCCOLI]), RICE)
  const grams = { sausage: 101, rice: 79, beans: 44, broccoli: 80 }
  assert.deepEqual(show(pot), grams)
  assert.deepEqual(show(type(pot, BROCCOLI, 85, 80)), grams)
})

test("a vegetable changes the main foods, and going back restores them", () => {
  const pot = type(BALANCED, BROCCOLI, 150)
  assert.deepEqual(show(pot), { chicken: 87, rice: 211, beans: 117, broccoli: 150, carrot: 80 })
  assert.deepEqual(type(pot, BROCCOLI, 80), BALANCED)
})

test("vegetables shrink only when the main foods are at 0 g", () => {
  assert.deepEqual(show(type(createPot(560, [CHICKEN, BROCCOLI, CARROT]), CHICKEN, 335)), {
    chicken: 335,
    broccoli: 50,
    carrot: 50,
  })
  assert.deepEqual(show(type(BALANCED, BROCCOLI, 2200)), {
    chicken: 0,
    rice: 0,
    beans: 0,
    broccoli: 2200,
    carrot: 33,
  })
})

test("the only main food, typed down, makes the vegetables grow", () => {
  const pot = createPot(560, [CHICKEN, BROCCOLI])
  assert.deepEqual(show(type(pot, CHICKEN, 300)), { chicken: 300, broccoli: 332 })
  assert.deepEqual(type(pot, CHICKEN, 300, 340), pot)
})

test("a food typed as 0 stays at 0 while the others change", () => {
  const pot = type(BALANCED, RICE, 0)
  assert.deepEqual(show(pot), { chicken: 196, rice: 0, beans: 265, broccoli: 80, carrot: 80 })
  assert.deepEqual(show(type(pot, CHICKEN, 100)), {
    chicken: 100,
    rice: 0,
    beans: 464,
    broccoli: 80,
    carrot: 80,
  })
  assert.equal(show(type(pot, CHICKEN, 100, 196)).rice, 0)
})

test("a food alone cannot change", () => {
  const pot = createPot(560, [CHICKEN])
  assert.deepEqual(getGramsRange(pot, "chicken"), { min: 352, max: 352 })
  assert.deepEqual(changeGrams(pot, "chicken", 300), { pot, problem: "nothingAdjusts" })
  assert.deepEqual(changeGrams(pot, "chicken", 0), { pot, problem: "lastFood" })
  assert.deepEqual(changeGrams(pot, "chicken", 400), { pot, problem: "tooMuch" })
})

test("the last food with grams cannot go to 0, even with others at 0 g", () => {
  const pot = type(createPot(560, [CHICKEN, RICE]), RICE, 0)
  assert.deepEqual(changeGrams(pot, "chicken", 0), { pot, problem: "lastFood" })
})

test("a food cannot change when all the others are locked", () => {
  const pot = lock(BALANCED, RICE, BEANS, BROCCOLI, CARROT)
  assert.deepEqual(changeGrams(pot, "chicken", 80), { pot, problem: "nothingAdjusts" })
  assert.deepEqual(changeGrams(pot, "chicken", 0), { pot, problem: "nothingAdjusts" })
  assert.deepEqual(changeGrams(pot, "chicken", 100), { pot, problem: "tooMuch" })
})

test("with everything locked, a gram that rounding leaves free does not count as room", () => {
  // The other foods leave 48 g for the 47 g of chicken.
  const pot = lock(createPot(304, FIVE), ...FIVE)
  assert.deepEqual(getGramsRange(pot, "chicken"), { min: 47, max: 47 })
})

test("locking and unlocking change no grams", () => {
  const locked = lock(BALANCED, ...FIVE)
  assert.deepEqual(show(locked), show(BALANCED))
  assert.ok(locked.foods.every((item) => item.locked))
  assert.equal(reachesKcal(locked), true)
  assert.deepEqual(lock(locked, ...FIVE), BALANCED)
  assert.deepEqual(lock(SQUEEZED, CHICKEN, CHICKEN), SQUEEZED)
})

test("the person can change a locked food, and it stays locked", () => {
  const locked = lock(BALANCED, CHICKEN)
  const pot = type(locked, CHICKEN, 150)
  assert.deepEqual(show(pot), show(type(BALANCED, CHICKEN, 150)))
  assert.equal(pot.foods.at(-1)?.locked, true)
  assert.deepEqual(type(pot, CHICKEN, 90), locked)
})

test("a food that enters with no room comes in when the locked one goes down", () => {
  const full = lock(createPot(560, [CHICKEN]), CHICKEN)
  const pot = [RICE, BEANS].reduce(addFood, full)
  assert.deepEqual(show(pot), { chicken: 352, rice: 0, beans: 0 })
  assert.deepEqual(show(type(pot, CHICKEN, 100)), { chicken: 100, rice: 235, beans: 130 })
})

test("a food that entered with no room takes part once the locked one is unlocked", () => {
  const meat = createFood("meat", "protein", { kcal: 160, protein: 30 })
  for (const [first, second] of [
    [meat, RICE],
    [RICE, meat],
  ] as const) {
    const full = lock(createPot(640, [first]), first)
    const pot = lock([second, BROCCOLI].reduce(addFood, full), first)
    // Each one had, or would have, the whole pot. So they share what 100 g of broccoli leave.
    assert.deepEqual(show(type(pot, BROCCOLI, 100)), { broccoli: 100, meat: 192, rice: 240 })
  }
})

test("a main food typed while the vegetables grew keeps its grams as its part", () => {
  const locked = lock(createPot(560, [CHICKEN, RICE, BROCCOLI]), RICE)
  const pot = lock(type(locked, CHICKEN, 50), RICE)
  const before = getEachKcal(pot)
  const after = getEachKcal(type(pot, BROCCOLI, 100))
  assert.ok(before.chicken && before.rice && after.chicken && after.rice)
  assert.ok(Math.abs(after.rice / after.chicken - before.rice / before.chicken) < 1e-9)
})

test("the protein of the locked foods counts for the goals", () => {
  const pot = addFood(lock(type(createPot(560, [RICE, CHICKEN]), CHICKEN, 50), CHICKEN), STEW)
  assert.deepEqual(show(pot), { stew: 259, chicken: 50, rice: 139 })
  assert.deepEqual(showTotals(pot), [560, 42])
})

test("a food with no calories can have any amount, and changes no other", () => {
  const pot = addFood(SQUEEZED, SALT)
  assert.deepEqual(getGramsRange(pot, "salt"), { min: 0, max: Infinity })
  const salty = type(pot, SALT, 5000)
  assert.deepEqual(show(salty), { ...show(pot), salt: 5000 })
  assert.equal(show(addFood(salty, OIL)).salt, 5000)
  assert.deepEqual(getGramsRange(createPot(560, [SALT]), "salt"), { min: 0, max: Infinity })
  assert.deepEqual(getGramsRange(createPot(560, [CHICKEN, SALT]), "chicken"), {
    min: 352,
    max: 352,
  })
})

test("with only vegetables, the others take the rest", () => {
  const pot = createPot(560, [BROCCOLI, CARROT])
  assert.deepEqual(show(type(pot, BROCCOLI, 1500)), { broccoli: 1500, carrot: 617 })
  assert.deepEqual(type(pot, BROCCOLI, 1500, 1018), pot)
})

/** Types the calories. It must work. */
function typeKcal(pot: Pot, kcal: number) {
  const { pot: next, problem } = changeKcal(pot, kcal)
  assert.equal(problem, undefined)
  assert.equal(next.kcal, kcal)
  return next
}

test("removing a food gives its calories to the others", () => {
  assert.deepEqual(removeFood(addFood(BALANCED, OIL), "oil"), BALANCED)
  assert.deepEqual(show(removeFood(BALANCED, "chicken")), {
    rice: 302,
    beans: 168,
    broccoli: 80,
    carrot: 80,
  })
})

test("a pot without foods keeps its calories, and is not a problem", () => {
  const pot = removeFood(createPot(560, [CHICKEN]), "chicken")
  assert.deepEqual(pot, createPot(560, []))
  assert.deepEqual(typeKcal(pot, 700), createPot(700, []))
})

test("new calories divide the pot again", () => {
  assert.deepEqual(show(typeKcal(BALANCED, 650)), {
    chicken: 105,
    rice: 257,
    beans: 143,
    broccoli: 80,
    carrot: 80,
  })
  assert.deepEqual(typeKcal(typeKcal(BALANCED, 30), 560), BALANCED)
})

test("typing the calories the pot already has changes nothing", () => {
  assert.equal(typeKcal(SQUEEZED, 560), SQUEEZED)
})

test("a moved chicken keeps its proportion when a food enters or leaves", () => {
  const pot = type(createPot(650, FIVE), CHICKEN, 180)
  const withOil = addFood(pot, OIL)
  assert.deepEqual(show(withOil), {
    oil: 10,
    chicken: 154,
    rice: 160,
    beans: 89,
    broccoli: 80,
    carrot: 80,
  })
  assert.deepEqual(show(removeFood(withOil, "oil")), show(pot))
  assert.equal(show(pot).chicken, 180)
})

test("a moved chicken keeps its proportion when the calories change", () => {
  const pot = type(createPot(650, FIVE), CHICKEN, 180)
  const bigger = typeKcal(pot, 800)
  assert.deepEqual(show(bigger), { chicken: 225, rice: 234, beans: 130, broccoli: 80, carrot: 80 })
  assert.deepEqual(show(typeKcal(bigger, 650)), show(pot))
  assert.deepEqual(show(typeKcal(typeKcal(pot, 30), 650)), show(pot))
})

test("a second food the person moved is remembered after the first one leaves", () => {
  const pot = type(BALANCED, CHICKEN, 150)
  const before = getEachKcal(type(pot, RICE, 100))
  const after = getEachKcal(removeFood(type(pot, RICE, 100), "chicken"))
  assert.ok(before.rice && before.beans && after.rice && after.beans)
  assert.ok(Math.abs(after.beans / after.rice - before.beans / before.rice) < 1e-9)
  assert.equal(show(removeFood(type(pot, RICE, 0), "chicken")).rice, 0)
})

test("a main food enters a moved pot with the share the automatic division gives it", () => {
  const pot = type(createPot(650, [CHICKEN, RICE, BEANS]), CHICKEN, 180)
  const getShare = ({ foods }: Pot) => {
    const pasta = foods.find(({ food }) => food.id === "pasta")
    return ((pasta?.grams ?? 0) * PASTA.per100g.kcal) / 100 / 650
  }
  const next = addFood(pot, PASTA)
  const automatic = createPot(650, [CHICKEN, RICE, BEANS, PASTA])
  assert.ok(Math.abs(getShare(next) - getShare(automatic)) < 1e-9)
  assert.deepEqual(show(removeFood(next, "pasta")), show(pot))
})

test("a moved vegetable keeps its grams while a main food can take the rest", () => {
  const pot = addFood(type(BALANCED, BROCCOLI, 150), OIL)
  assert.equal(show(pot).broccoli, 150)
  assert.equal(show(typeKcal(pot, 700)).broccoli, 150)
  // Its 2200 g left almost no room for the carrot, but the main foods take the new calories.
  assert.deepEqual(show(typeKcal(type(BALANCED, BROCCOLI, 2200), 1000)).broccoli, 2200)
})

test("vegetables go back to their portion when a food enters after they grew", () => {
  const pot = type(createPot(560, [CHICKEN, BROCCOLI]), CHICKEN, 300)
  assert.deepEqual(show(addFood(pot, OIL)), { oil: 10, chicken: 284, broccoli: 80 })
})

test("after too much, the main foods at 0 g stay there and the vegetables come back", () => {
  const zeros = { rice: 0, beans: 0, broccoli: 80, carrot: 80 }
  assert.deepEqual(show(typeKcal(SQUEEZED, 700)), { ...zeros, chicken: 413 })
  assert.deepEqual(show(addFood(SQUEEZED, OIL)), { ...zeros, oil: 10, chicken: 269 })
  const { pasta, rice } = show(addFood(SQUEEZED, PASTA))
  assert.ok(pasta)
  assert.equal(rice, 0)
  // They come back when the big one goes down.
  assert.deepEqual(
    show(type(typeKcal(SQUEEZED, 700), CHICKEN, 100)),
    show(type(typeKcal(BALANCED, 700), CHICKEN, 100))
  )
})

test("the foods squeezed to 0 g come back when the big one leaves", () => {
  assert.deepEqual(removeFood(SQUEEZED, "chicken"), removeFood(BALANCED, "chicken"))
})

test("only vegetables keep the proportion between them", () => {
  const pot = type(createPot(560, [BROCCOLI, CARROT]), BROCCOLI, 1500)
  assert.deepEqual(show(typeKcal(pot, 700)), { broccoli: 1875, carrot: 771 })
  assert.deepEqual(show(addFood(pot, CHICKEN)), { chicken: 307, broccoli: 195, carrot: 80 })
})

test("vegetables that were all typed keep the proportion too", () => {
  const pot = type(createPot(560, [BROCCOLI, CARROT, OIL]), BROCCOLI, 800)
  const typed = type(pot, CARROT, 400)
  const before = getEachKcal(typed)
  const after = getEachKcal(typeKcal(removeFood(typed, "oil"), 700))
  assert.ok(before.broccoli && before.carrot && after.broccoli && after.carrot)
  assert.ok(Math.abs(after.broccoli / after.carrot - before.broccoli / before.carrot) < 1e-9)
})

test("a vegetable that took everything lets the others come back", () => {
  const { pot, problem } = changeGrams(createPot(560, [BROCCOLI, CARROT]), "broccoli", 3000)
  assert.equal(problem, "tooMuch")
  assert.deepEqual(show(pot), { broccoli: 2240, carrot: 0 })
  assert.deepEqual(show(type(pot, BROCCOLI, 1500)), { broccoli: 1500, carrot: 617 })
})

test("a food typed as 0 stays at 0 while another can take the calories", () => {
  const pot = type(createPot(560, [CHICKEN, RICE, BROCCOLI]), RICE, 0)
  assert.equal(show(typeKcal(pot, 700)).rice, 0)
  assert.deepEqual(show(removeFood(pot, "chicken")), { rice: 0, broccoli: 2240 })
  assert.deepEqual(show(addFood(removeFood(pot, "chicken"), BEANS)), {
    beans: 701,
    rice: 0,
    broccoli: 80,
  })
})

test("when only foods typed as 0 are left, the pot forgets the zeros", () => {
  for (const zeroed of [RICE, BROCCOLI]) {
    const pot = removeFood(type(createPot(560, [CHICKEN, zeroed]), zeroed, 0), "chicken")
    assert.deepEqual(pot, createPot(560, [zeroed]))
  }
})

test("a food typed as 0 stays at 0 when a new one enters to take the calories", () => {
  const zeroed = type(createPot(560, [CHICKEN, RICE, BEANS]), RICE, 0)
  const pot = typeKcal(addFood(lock(zeroed, CHICKEN, BEANS), PASTA), 700)
  const { rice, pasta } = show(pot)
  assert.equal(rice, 0)
  assert.ok(pasta)
})

test("forgetting the zeros does not forget that a locked food was moved", () => {
  const zeroed = type(type(createPot(560, [CHICKEN, RICE, BROCCOLI]), CHICKEN, 150), RICE, 0)
  const pot = removeFood(lock(zeroed, CHICKEN), "broccoli")
  assert.deepEqual(show(pot), { chicken: 340, rice: 15 })
  assert.deepEqual(show(typeKcal(lock(pot, CHICKEN), 1120)), { chicken: 680, rice: 30 })
})

test("a pot with everything locked keeps the typed calories, and says that it does not reach them", () => {
  const locked = lock(BALANCED, ...FIVE)
  const bigger = typeKcal(locked, 700)
  assert.deepEqual(show(bigger), show(BALANCED))
  assert.equal(reachesKcal(bigger), false)
  assert.equal(reachesKcal(typeKcal(bigger, 560)), true)
})

test("unlocking a food in a pot that does not reach its calories gives it the rest", () => {
  const bigger = typeKcal(lock(BALANCED, ...FIVE), 700)
  const pot = lock(bigger, RICE)
  assert.deepEqual(show(pot), { chicken: 90, rice: 328, beans: 121, broccoli: 80, carrot: 80 })
  assert.equal(reachesKcal(pot), true)
})

test("the locked foods left alone do not reach the calories until one is unlocked", () => {
  const pot = ["rice", "beans", "broccoli", "carrot"].reduce(removeFood, lock(BALANCED, CHICKEN))
  assert.deepEqual(show(pot), { chicken: 90 })
  assert.equal(pot.kcal, 560)
  assert.equal(reachesKcal(pot), false)
  assert.deepEqual(show(lock(pot, CHICKEN)), { chicken: 352 })
})

test("a food alone and locked, below the calories, can only go up", () => {
  const pot = ["rice", "beans", "broccoli", "carrot"].reduce(removeFood, lock(BALANCED, CHICKEN))
  assert.deepEqual(getGramsRange(pot, "chicken"), { min: 90, max: 352 })
  assert.equal(changeGrams(pot, "chicken", 80).problem, "nothingAdjusts")
  assert.deepEqual(show(type(pot, CHICKEN, 200)), { chicken: 200 })
})

test("calories below what the locked foods have are refused", () => {
  const pot = lock(type(BALANCED, CHICKEN, 300), CHICKEN)
  assert.deepEqual(changeKcal(pot, 400), { pot, problem: "belowLocked" })
  assert.equal(changeKcal(pot, 476).problem, "belowLocked")
  assert.deepEqual(show(typeKcal(pot, 477)), {
    chicken: 300,
    rice: 0,
    beans: 0,
    broccoli: 0,
    carrot: 0,
  })
})

test("missing calories that rounding explains do not count, but more than that does", () => {
  const nuts = createFood("nuts", "nuts", { kcal: 600 })
  const pot = lock(createPot(600, [nuts]), nuts)
  // 0.5 g has 3 kcal.
  assert.equal(reachesKcal(typeKcal(pot, 603)), true)
  assert.equal(reachesKcal(typeKcal(pot, 604)), false)
  // 476 / 5.44 is 87.5, which floating point keeps as 87.49999999999999.
  const seeds = createFood("seeds", "vegetable", { kcal: 544 })
  assert.equal(reachesKcal(createPot(476, [seeds])), true)
})

test("a locked food that rounds down and misses calories takes them when unlocked", () => {
  // 107 kcal are 19.31 g, which show as 19 g and 105.26 kcal: 3.74 below 109, and 0.5 g has 2.77.
  const juice = createFood("juice", "drink", { kcal: 554 })
  const pot = typeKcal(lock(createPot(107, [juice]), juice), 109)
  assert.equal(reachesKcal(pot), false)
  assert.deepEqual(show(lock(pot, juice)), { juice: 20 })
})

const GROUPS: FoodGroup[] = [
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
]

/** From 0 up to `limit`, always the same sequence. */
function createRandom(seed: number) {
  let current = seed
  return (limit: number) => {
    current = (current * 48_271) % 2_147_483_647
    return current % limit
  }
}

/** One random action, and the food that may change even if it is locked. */
function act(pot: Pot, random: (limit: number) => number): { pot: Pot; typedId?: string } {
  const id = pot.foods[random(pot.foods.length + 1)]?.food.id
  if (id === undefined || random(10) < 3) {
    const group = GROUPS[random(GROUPS.length)] ?? "starch"
    const kcal = random(8) === 0 ? 0 : 1 + random(900)
    const food = createFood(`${group}-${random(1_000_000)}`, group, { kcal, protein: random(35) })
    return { pot: addFood(pot, food) }
  }
  const action = random(6)
  if (action === 0) return { pot: removeFood(pot, id) }
  if (action === 1) return { pot: toggleLock(pot, id), typedId: id }
  if (action === 2) return { pot: changeKcal(pot, 1 + random(1200)).pot }
  return { pot: changeGrams(pot, id, random(4) === 0 ? 0 : random(500)).pot, typedId: id }
}

/** The amounts are possible, and they add up to the pot when an unlocked food can take the rest. */
function checkGrams(pot: Pot) {
  for (const { food, grams, base } of pot.foods) {
    assert.ok(Number.isFinite(grams) && grams >= 0, `${food.id} has ${grams} g`)
    assert.ok(Number.isFinite(base) && base >= 0, `${food.id} has a base of ${base} g`)
  }
  if (!pot.foods.some(({ food, locked }) => !locked && food.per100g.kcal > 0)) return

  const { kcal } = getTotals(pot.foods)
  const halfGrams = pot.foods.map(({ food }) => food.per100g.kcal / 200)
  const rounding = halfGrams.reduce((total, value) => total + value, 1e-6)
  assert.ok(Math.abs(kcal - pot.kcal) <= rounding, `${kcal} of ${pot.kcal} kcal`)
  assert.ok(reachesKcal(pot))
}

function checkLocked(before: Pot, after: Pot, typedId: string | undefined) {
  for (const { food, grams, locked } of before.foods) {
    const same = after.foods.find((item) => item.food.id === food.id)
    if (locked && same && food.id !== typedId) assert.equal(same.grams, grams)
  }
}

test("whatever the person does, the foods add up to the pot, and the locked ones stay", () => {
  const random = createRandom(7)
  for (let round = 0; round < 100; round += 1) {
    let pot = createPot(100 + random(1000), [])
    for (let step = 0; step < 15; step += 1) {
      const next = act(pot, random)
      checkGrams(next.pot)
      checkLocked(pot, next.pot, next.typedId)
      pot = next.pot
    }
  }
})
