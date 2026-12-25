import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { Lunchbox } from "../core/domain/lunchbox.ts"
import { createLunchboxStore } from "./lunchboxStore.ts"
import { createStorage } from "./testStorage.ts"

const KEY = "pote:lunchboxes"

const RICE = { id: "taco:3", grams: 281.640625, locked: false, moved: true, base: 200 }
const FIRST: Lunchbox = {
  id: "first",
  name: "Arroz de domingo",
  meal: "any",
  savedAt: "2026-12-25T12:00:00.000Z",
  lastUsedAt: null,
  pot: { kcal: 650, kcalTyped: true, proteinPerKcal: 0.075, foods: [RICE] },
}
const SECOND: Lunchbox = {
  ...FIRST,
  id: "second",
  name: "Janta",
  meal: "dinner",
  lastUsedAt: "2026-12-26T12:00:00.000Z",
}
const BROKEN = { ...FIRST, id: "broken", pot: { kcal: "muito" } }

const inFormat = (...items: unknown[]) => JSON.stringify({ version: 1, data: items })

function open(stored?: string) {
  const storage = createStorage(KEY, stored)
  return { store: createLunchboxStore(() => storage), getStored: () => storage.getItem(KEY) }
}

test("nothing saved reads as no lunchboxes", async () => {
  assert.deepEqual(await open().store.read(), { lunchboxes: [], damaged: 0 })
})

test("the last one saved comes first, and each comes back as it was", async () => {
  const { store } = open()
  assert.equal(await store.save(FIRST), "saved")
  assert.equal(await store.save(SECOND), "saved")
  assert.deepEqual(await store.read(), { lunchboxes: [SECOND, FIRST], damaged: 0 })
})

test("the stored text has the version and the whole pot", async () => {
  const { store, getStored } = open()
  await store.save(FIRST)
  assert.equal(
    getStored(),
    '{"version":1,"data":[{"id":"first","name":"Arroz de domingo","meal":"any","savedAt":"2026-12-25T12:00:00.000Z","lastUsedAt":null,"pot":{"kcal":650,"kcalTyped":true,"proteinPerKcal":0.075,"foods":[{"id":"taco:3","grams":281.640625,"locked":false,"moved":true,"base":200}]}}]}'
  )
})

test("one with the same id takes the place of the old one", async () => {
  const { store } = open(inFormat(SECOND, FIRST))
  const renamed = { ...FIRST, name: "Arroz de segunda" }
  await store.save(renamed)
  assert.deepEqual((await store.read()).lunchboxes, [SECOND, renamed])
})

test("two saves without waiting keep both", async () => {
  const { store } = open()
  await Promise.all([store.save(FIRST), store.save(SECOND)])
  assert.deepEqual((await store.read()).lunchboxes, [SECOND, FIRST])
})

describe("a damaged one is counted, hides no other, and stays as it was after a save", () => {
  for (const [problem, item] of [
    ["a broken pot", BROKEN],
    ["no name", { ...FIRST, name: "" }],
    ["a name of 61 characters", { ...FIRST, name: "a".repeat(61) }],
    ["another meal", { ...FIRST, meal: "breakfast" }],
    ["a date that is not one", { ...FIRST, savedAt: "ontem" }],
    ["a last use that is not a date", { ...FIRST, lastUsedAt: "ontem" }],
    ["not even an object", "marmita"],
    ["null", null],
  ] as const) {
    test(problem, async () => {
      const { store, getStored } = open(inFormat(item, SECOND))
      assert.deepEqual(await store.read(), { lunchboxes: [SECOND], damaged: 1 })
      const added = { ...FIRST, id: "third" }
      await store.save(added)
      assert.equal(getStored(), inFormat(added, item, SECOND))
    })
  }
})

test("a field of a newer release survives a save of another lunchbox", async () => {
  const newer = { ...FIRST, color: "green", pot: { ...FIRST.pot, note: "sem sal" } }
  const { store, getStored } = open(inFormat(newer))
  assert.deepEqual(await store.read(), { lunchboxes: [FIRST], damaged: 0 })
  await store.save(SECOND)
  assert.equal(getStored(), inFormat(SECOND, newer))
})

for (const [problem, stored] of [
  ["broken JSON", '{"version":1,'],
  ["another version", JSON.stringify({ version: 2, data: [FIRST] })],
  ["something that is not a list", JSON.stringify({ version: 1, data: FIRST })],
] as const) {
  test(`${problem} is a read error, and a save changes nothing`, async () => {
    const { store, getStored } = open(stored)
    await assert.rejects(store.read())
    assert.equal(await store.save(FIRST), "unreadable")
    assert.equal(getStored(), stored)
  })
}

for (const method of ["getItem", "setItem"] as const) {
  test(`rejects when the browser refuses ${method}`, async () => {
    const storage = {
      ...createStorage(KEY),
      [method]: () => {
        throw new Error("refused")
      },
    }
    await assert.rejects(createLunchboxStore(() => storage).save(FIRST), /refused/)
  })
}
