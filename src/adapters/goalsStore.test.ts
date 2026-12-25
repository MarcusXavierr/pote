import assert from "node:assert/strict"
import { test } from "node:test"
import { DEFAULT_GOALS, type Goals } from "../core/domain/goals.ts"
import { createGoalsStore } from "./goalsStore.ts"

const KEY = "pote:goals"

/** What the adapter uses of the browser's storage. */
function createStorage(stored?: string) {
  const values = new Map<string, string>()
  if (stored !== undefined) values.set(KEY, stored)
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}

const inFormat = (goals: object) => JSON.stringify({ version: 1, data: goals })

test("nothing saved reads as null", async () => {
  const storage = createStorage()
  assert.equal(await createGoalsStore(() => storage).read(), null)
})

for (const split of [
  { kind: "suggested", meals: "both" },
  { kind: "suggested", meals: "dinner" },
  { kind: "typed", lunch: 700, dinner: 0 },
] as const) {
  test(`goals with the split ${JSON.stringify(split)} come back as they were saved`, async () => {
    const storage = createStorage()
    const goals: Goals = { ...DEFAULT_GOALS, dailyKcal: 2000, split }
    await createGoalsStore(() => storage).save(goals)
    assert.deepEqual(await createGoalsStore(() => storage).read(), goals)
  })
}

for (const choice of [
  { macros: { kind: "preset", preset: "moreProtein" } },
  { macros: { kind: "preset", preset: "fewerCarbs" } },
  { macros: { kind: "typed", protein: 160, carbs: 240, fat: 0 } },
  { fiber: { kind: "typed", grams: 35 } },
  { fiber: { kind: "typed", grams: 0 } },
] as const) {
  test(`goals with ${JSON.stringify(choice)} come back as they were saved`, async () => {
    const storage = createStorage()
    const goals: Goals = { ...DEFAULT_GOALS, ...choice }
    await createGoalsStore(() => storage).save(goals)
    assert.deepEqual(await createGoalsStore(() => storage).read(), goals)
  })
}

test("the stored text has the version and the goals", async () => {
  const storage = createStorage()
  await createGoalsStore(() => storage).save(DEFAULT_GOALS)
  assert.equal(
    storage.getItem(KEY),
    '{"version":1,"data":{"dailyKcal":2100,"split":{"kind":"suggested","meals":"both"},"macros":{"kind":"preset","preset":"balanced"},"fiber":{"kind":"suggested"}}}'
  )
})

for (const [problem, stored] of [
  ["broken JSON", '{"version":1,'],
  ["text with no version", '"2100"'],
  ["another version", JSON.stringify({ version: 2, data: DEFAULT_GOALS })],
  ["a daily goal of 0", inFormat({ ...DEFAULT_GOALS, dailyKcal: 0 })],
  [
    "a negative meal",
    inFormat({ ...DEFAULT_GOALS, split: { kind: "typed", lunch: -1, dinner: 0 } }),
  ],
  [
    "a negative macro",
    inFormat({ ...DEFAULT_GOALS, macros: { kind: "typed", protein: 160, carbs: -1, fat: 60 } }),
  ],
  ["negative fiber", inFormat({ ...DEFAULT_GOALS, fiber: { kind: "typed", grams: -1 } })],
] as const) {
  test(`${problem} is a read error and stays stored`, async () => {
    const storage = createStorage(stored)
    await assert.rejects(createGoalsStore(() => storage).read())
    assert.equal(storage.getItem(KEY), stored)
  })
}

test("saving replaces goals that could not be read", async () => {
  const storage = createStorage("damaged")
  const store = createGoalsStore(() => storage)
  await store.save(DEFAULT_GOALS)
  assert.deepEqual(await store.read(), DEFAULT_GOALS)
})

test("a browser that blocks storage rejects instead of throwing", async () => {
  const store = createGoalsStore(() => {
    throw new Error("blocked")
  })
  await assert.rejects(store.read(), /blocked/)
  await assert.rejects(store.save(DEFAULT_GOALS), /blocked/)
})

test("a full storage rejects the save", async () => {
  const store = createGoalsStore(() => ({
    getItem: () => null,
    setItem: () => {
      throw new Error("full")
    },
  }))
  await assert.rejects(store.save(DEFAULT_GOALS), /full/)
})
