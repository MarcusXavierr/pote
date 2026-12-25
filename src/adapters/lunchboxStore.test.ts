import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { Lunchbox } from "../core/domain/lunchbox.ts"
import type { LunchboxStore } from "../core/ports/LunchboxStore.ts"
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

describe("changing some fields", () => {
  test("changes only them, and nothing else of the list", async () => {
    const newer = { ...FIRST, color: "green", pot: { ...FIRST.pot, note: "sem sal" } }
    const { store, getStored } = open(inFormat(BROKEN, newer, SECOND))
    assert.equal(await store.change("first", { name: "Arroz de segunda" }), "saved")
    assert.equal(getStored(), inFormat(BROKEN, { ...newer, name: "Arroz de segunda" }, SECOND))
    assert.equal(await store.change("second", { lastUsedAt: FIRST.savedAt }), "saved")
    assert.equal(
      getStored(),
      inFormat(
        BROKEN,
        { ...newer, name: "Arroz de segunda" },
        { ...SECOND, lastUsedAt: FIRST.savedAt }
      )
    )
  })

  test("of one that is not there says so and writes nothing", async () => {
    for (const stored of [undefined, inFormat(BROKEN, FIRST)]) {
      const { store, getStored } = open(stored)
      assert.equal(await store.change("second", { name: "Janta" }), "missing")
      assert.equal(getStored(), stored ?? null)
    }
  })

  test("of one that cannot be read would hide the change, so it stays as it was", async () => {
    const { store, getStored } = open(inFormat(BROKEN))
    assert.equal(await store.change("broken", { pot: FIRST.pot }), "missing")
    assert.equal(getStored(), inFormat(BROKEN))
  })
})

/** Removes the one that the screen shows, does something else, and puts it back. */
async function removeAndPutBack(stored: string, meanwhile?: (store: LunchboxStore) => unknown) {
  const { store, getStored } = open(stored)
  const putBack = await store.remove(FIRST)
  assert.ok(typeof putBack === "function")
  await meanwhile?.(store)
  assert.equal(await putBack(), "saved")
  return getStored()
}

describe("removing", () => {
  test("takes only that one out, and leaves the others as they were", async () => {
    const newer = { ...FIRST, color: "green" }
    const { store, getStored } = open(inFormat(BROKEN, SECOND, newer, null))
    await store.remove(SECOND)
    assert.equal(getStored(), inFormat(BROKEN, newer, null))
  })

  test("one that is not there counts as removed", async () => {
    for (const stored of [undefined, inFormat(FIRST)]) {
      const { store, getStored } = open(stored)
      assert.notEqual(await store.remove(SECOND), "unreadable")
      assert.equal(getStored(), stored ?? null)
    }
  })

  test("what comes back is what was stored, and not the older one of the screen", async () => {
    const newer = { ...FIRST, name: "Arroz de segunda", color: "green" }
    assert.equal(
      await removeAndPutBack(inFormat(BROKEN, SECOND, newer)),
      inFormat(newer, BROKEN, SECOND)
    )
  })

  test("one that another tab had removed comes back too", async () => {
    assert.equal(await removeAndPutBack(inFormat(SECOND)), inFormat(FIRST, SECOND))
  })

  test("one that is there again is never replaced", async () => {
    const updated = { ...FIRST, name: "Arroz de segunda" }
    assert.equal(
      await removeAndPutBack(inFormat(FIRST, SECOND), (store) => store.save(updated)),
      inFormat(updated, SECOND)
    )
  })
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
    assert.equal(await store.change("first", { name: "Janta" }), "unreadable")
    assert.equal(await store.remove(FIRST), "unreadable")
    assert.equal(getStored(), stored)
  })
}

for (const method of ["getItem", "setItem"] as const) {
  test(`rejects when the browser refuses ${method}`, async () => {
    const storage = {
      ...createStorage(KEY, inFormat(FIRST)),
      [method]: () => {
        throw new Error("refused")
      },
    }
    const store = createLunchboxStore(() => storage)
    await assert.rejects(store.save(FIRST), /refused/)
    await assert.rejects(store.change("first", { name: "Janta" }), /refused/)
    await assert.rejects(store.remove(FIRST), /refused/)
  })
}
