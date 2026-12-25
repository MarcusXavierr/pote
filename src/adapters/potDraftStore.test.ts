import assert from "node:assert/strict"
import { test } from "node:test"
import type { SavedPot } from "../core/domain/potEditor.ts"
import { createPotDraftStore } from "./potDraftStore.ts"
import { createStorage } from "./testStorage.ts"

const KEY = "pote:draft"

const RICE = { id: "taco:3", grams: 281.640625, locked: false, moved: true, base: 200 }
const CHICKEN = { id: "taco:410", grams: 0, locked: true, moved: false, base: 0 }
const POT: SavedPot = {
  kcal: 650,
  kcalTyped: true,
  proteinPerKcal: 0.075,
  foods: [RICE, CHICKEN],
}

const inFormat = (pot: object) => JSON.stringify({ version: 1, data: pot })

test("nothing saved reads as null", async () => {
  const storage = createStorage(KEY)
  assert.equal(await createPotDraftStore(() => storage).read(), null)
})

for (const pot of [POT, { ...POT, foods: [], kcalTyped: false, proteinPerKcal: 0 }]) {
  test(`a pot with ${pot.foods.length} foods comes back as it was saved`, async () => {
    const storage = createStorage(KEY)
    await createPotDraftStore(() => storage).save(pot)
    assert.deepEqual(await createPotDraftStore(() => storage).read(), pot)
  })
}

test("the stored text has the version and the pot", async () => {
  const storage = createStorage(KEY)
  await createPotDraftStore(() => storage).save(POT)
  assert.equal(
    storage.getItem(KEY),
    '{"version":1,"data":{"kcal":650,"kcalTyped":true,"proteinPerKcal":0.075,"foods":[{"id":"taco:3","grams":281.640625,"locked":false,"moved":true,"base":200},{"id":"taco:410","grams":0,"locked":true,"moved":false,"base":0}]}}'
  )
})

test("the lunchbox it came from is stored at the end, and comes back", async () => {
  const storage = createStorage(KEY)
  const linked = { ...POT, foods: [CHICKEN], lunchboxId: "first" }
  await createPotDraftStore(() => storage).save(linked)
  assert.equal(
    storage.getItem(KEY),
    '{"version":1,"data":{"kcal":650,"kcalTyped":true,"proteinPerKcal":0.075,"foods":[{"id":"taco:410","grams":0,"locked":true,"moved":false,"base":0}],"lunchboxId":"first"}}'
  )
  assert.deepEqual(await createPotDraftStore(() => storage).read(), linked)
})

test("a draft stored before lunchboxes were linked opens, without the key", async () => {
  const old = `{"version":1,"data":{"kcal":560,"kcalTyped":true,"proteinPerKcal":0.075,"foods":[{"id":"taco:3","grams":281.640625,"locked":false,"moved":true,"base":200}]}}`
  const draft = await createPotDraftStore(() => createStorage(KEY, old)).read()
  assert.deepEqual(draft, { kcal: 560, kcalTyped: true, proteinPerKcal: 0.075, foods: [RICE] })
  assert.ok(draft)
  assert.equal("lunchboxId" in draft, false)
})

for (const [problem, stored] of [
  ["broken JSON", '{"version":1,'],
  ["another version", JSON.stringify({ version: 2, data: POT })],
  ["a pot of 0 kcal", inFormat({ ...POT, kcal: 0 })],
  ["a pot of 650.5 kcal", inFormat({ ...POT, kcal: 650.5 })],
  ["negative protein", inFormat({ ...POT, proteinPerKcal: -1 })],
  ["negative grams", inFormat({ ...POT, foods: [{ ...RICE, grams: -1 }] })],
  ["a negative base", inFormat({ ...POT, foods: [{ ...RICE, base: -1 }] })],
  ["a link that is not an id", inFormat({ ...POT, lunchboxId: 7 })],
  ["a food with no lock", inFormat({ ...POT, foods: [{ ...RICE, locked: undefined }] })],
] as const) {
  test(`${problem} is a read error, and stays stored until the next save`, async () => {
    const storage = createStorage(KEY, stored)
    const store = createPotDraftStore(() => storage)
    await assert.rejects(store.read())
    assert.equal(storage.getItem(KEY), stored)
    await store.save(POT)
    assert.deepEqual(await store.read(), POT)
  })
}
