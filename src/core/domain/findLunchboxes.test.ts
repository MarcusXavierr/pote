import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { matchesSearch, type MealFilter, sortLunchboxes } from "./findLunchboxes.ts"
import type { Lunchbox, LunchboxMeal } from "./lunchbox.ts"

const create = (lunchbox: Partial<Lunchbox>): Lunchbox => ({
  id: "test",
  name: "Frango com arroz",
  meal: "lunch",
  savedAt: "2026-12-01T12:00:00.000Z",
  lastUsedAt: null,
  pot: { kcal: 650, kcalTyped: false, proteinPerKcal: 0.075, foods: [] },
  ...lunchbox,
})

const sortIds = (...lunchboxes: Lunchbox[]) => sortLunchboxes(lunchboxes).map(({ id }) => id)

describe("the order", () => {
  test("is by the last use or, without one, by when it was saved", () => {
    const old = create({ id: "old", savedAt: "2026-12-02T12:00:00.000Z" })
    const recent = create({ id: "recent", savedAt: "2026-12-10T12:00:00.000Z" })
    const used = create({ id: "used", lastUsedAt: "2026-12-05T12:00:00.000Z" })
    assert.deepEqual(sortIds(old, used, recent), ["recent", "used", "old"])
  })

  test("compares moments, and not the text of the dates", () => {
    const later = create({ id: "later", savedAt: "2026-12-01T12:00:00.500Z" })
    const sooner = create({ id: "sooner", savedAt: "2026-12-01T12:00:00Z" })
    assert.deepEqual(sortIds(sooner, later), ["later", "sooner"])
  })

  test("keeps equal dates as they were stored, and does not change the list it gets", () => {
    const stored = [
      create({ id: "a" }),
      create({ id: "b" }),
      create({ id: "c", lastUsedAt: "2026-12-05T12:00:00.000Z" }),
    ]
    assert.deepEqual(sortIds(...stored), ["c", "a", "b"])
    sortLunchboxes(stored)
    assert.deepEqual(
      stored.map(({ id }) => id),
      ["a", "b", "c"]
    )
  })
})

describe("the search", () => {
  for (const [text, name, isFound] of [
    ["", "Frango com arroz", true],
    ["  ", "Frango com arroz", true],
    ["?", "Frango com arroz", true],
    ["frango", "Frango com arroz", true],
    ["FRANGO", "Frango com arroz", true],
    ["ang", "Frango com arroz", true],
    ["frango arroz", "Frango com arroz", true],
    ["arroz frango", "Frango com arroz", true],
    ["frango feijao", "Frango com arroz", false],
    ["feijao", "Arroz e feijão", true],
    ["feijão", "Arroz e feijao", true],
    ["batata doce", "Purê de batata-doce", true],
    ["peixe", "Frango com arroz", false],
  ] as const) {
    test(`"${text}" ${isFound ? "finds" : "does not find"} "${name}"`, () => {
      assert.equal(matchesSearch(create({ name }), { text, meal: "all" }), isFound)
    })
  }
})

describe("the meal", () => {
  const found: Record<LunchboxMeal, MealFilter[]> = {
    lunch: ["all", "lunch"],
    dinner: ["all", "dinner"],
    any: ["all", "lunch", "dinner"],
  }
  for (const meal of ["lunch", "dinner", "any"] as const) {
    test(`${meal} shows with ${found[meal].join(", ")}`, () => {
      const filters = (["all", "lunch", "dinner"] as const).filter((filter) =>
        matchesSearch(create({ meal }), { text: "", meal: filter })
      )
      assert.deepEqual(filters, found[meal])
    })
  }

  test("counts together with the text", () => {
    assert.equal(matchesSearch(create({}), { text: "frango", meal: "dinner" }), false)
    assert.equal(matchesSearch(create({}), { text: "peixe", meal: "lunch" }), false)
  })
})
