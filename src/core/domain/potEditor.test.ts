import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type { FoodGroup } from "./food.ts"
import { DEFAULT_GOALS, type Goals } from "./goals.ts"
import { type Ingredient, startPot, toggleLock } from "./pot.ts"
import {
  editPot,
  followGoals,
  getPotStatus,
  type PotDraft,
  type PotEdit,
  type PotEditor,
  restorePot,
  toSavedDraft,
  toSavedPot,
} from "./potEditor.ts"

const createFood = (
  id: string,
  group: FoodGroup,
  [kcal, protein, carbs, fat, fiber]: [number, number, number, number, number]
): Ingredient => ({ id, group, per100g: { kcal, protein, carbs, fat, fiber } })

const CHICKEN = createFood("chicken", "protein", [159, 32, 0, 2.5, 0])
const RICE = createFood("rice", "starch", [128, 2.5, 28.1, 0.2, 1.6])
const BEANS = createFood("beans", "beans", [76, 4.8, 13.6, 0.5, 8.5])
const CATALOG = new Map([CHICKEN, RICE, BEANS].map((food) => [food.id, food]))

const OTHER_GOALS: Goals = {
  ...DEFAULT_GOALS,
  split: { kind: "typed", lunch: 800, dinner: 500 },
  macros: { kind: "preset", preset: "moreProtein" },
}

const EMPTY: PotEditor = {
  draft: { pot: startPot(null), kcalTyped: false },
  past: [],
  changed: false,
  unreadable: false,
}

const add = (food: Ingredient): PotEdit => ({ type: "add", food })
const typeGrams = (id: string, grams: number): PotEdit => ({ type: "typeGrams", id, grams })
const typeKcal = (kcal: number): PotEdit => ({ type: "typeKcal", kcal })
const step = (id: string, by: 5 | -5): PotEdit => ({ type: "step", id, by })
const lock = (id: string): PotEdit => ({ type: "toggleLock", id })
const remove = (id: string): PotEdit => ({ type: "remove", id })
const UNDO: PotEdit = { type: "undo" }

const run = (editor: PotEditor, ...edits: PotEdit[]) =>
  edits.reduce((current, edit) => editPot(current, edit, null), editor)

const THREE = run(EMPTY, add(CHICKEN), add(RICE), add(BEANS))

const getGrams = ({ draft }: { draft: PotDraft }) =>
  Object.fromEntries(draft.pot.foods.map(({ food, grams }) => [food.id, Math.round(grams)]))

const getStatus = (editor: PotEditor) => getPotStatus(editor.draft.pot)

describe("the edits", () => {
  test("each kind changes the pot, and undo brings back the same draft", () => {
    for (const edit of [
      add({ ...RICE, id: "brown rice" }),
      remove("beans"),
      lock("chicken"),
      step("rice", 5),
      step("rice", -5),
      typeGrams("rice", 200),
      typeKcal(800),
    ]) {
      const edited = run(THREE, edit)
      assert.notDeepEqual(edited.draft, THREE.draft)
      assert.equal(edited.past.length, THREE.past.length + 1)
      const undone = run(edited, UNDO)
      assert.equal(undone.draft, THREE.draft)
      assert.deepEqual(undone.past, THREE.past)
    }
  })

  test("the grams are those of the rules", () => {
    assert.deepEqual(getGrams(THREE), { beans: 158, rice: 282, chicken: 107 })
    assert.deepEqual(getGrams(run(THREE, typeGrams("rice", 200))), {
      beans: 215,
      rice: 200,
      chicken: 145,
    })
    assert.deepEqual(getGrams(run(THREE, typeGrams("rice", 200), remove("beans"))), {
      rice: 267,
      chicken: 194,
    })
    assert.equal(run(THREE, lock("chicken")).draft.pot.foods[2]?.locked, true)
    assert.equal(run(THREE, typeKcal(800)).draft.pot.kcal, 800)
  })

  test("undo goes back one edit at a time to the start, and then does nothing", () => {
    const start = run(THREE, UNDO, UNDO, UNDO)
    assert.deepEqual(start.draft, EMPTY.draft)
    assert.deepEqual(start.past, [])
    assert.equal(run(start, UNDO).draft, start.draft)
  })

  test("the first change ends the notice of an unreadable pot and asks for a save", () => {
    const unreadable = { ...EMPTY, unreadable: true }
    const refused = run(unreadable, typeKcal(650))
    assert.equal(refused.unreadable, true)
    assert.equal(refused.changed, false)
    const edited = run(unreadable, add(RICE))
    assert.equal(edited.unreadable, false)
    assert.equal(edited.changed, true)
    const undone = run(edited, UNDO)
    assert.equal(undone.unreadable, false)
    assert.equal(undone.changed, true)
  })

  test("a food that is already there is not added again", () => {
    const again = run(THREE, add(RICE))
    assert.equal(again.draft, THREE.draft)
    assert.equal(again.past, THREE.past)
  })
})

describe("starting over, after saving", () => {
  const START: PotEdit = { type: "startOver" }

  test("gives the empty pot of the start, even after typed calories, and nothing to undo", () => {
    const started = run(THREE, typeKcal(800), START)
    assert.deepEqual(started, { ...EMPTY, changed: true })
    assert.equal(run(started, UNDO).draft, started.draft)
  })

  test("follows the goals of now", () => {
    const { draft } = editPot(THREE, START, OTHER_GOALS)
    assert.deepEqual(draft, { pot: startPot(OTHER_GOALS), kcalTyped: false })
  })

  test("ends the notice of an unreadable pot", () => {
    assert.equal(run({ ...EMPTY, unreadable: true }, START).unreadable, false)
  })
})

describe("a pot that came from a lunchbox", () => {
  const LINKED: PotEditor = { ...THREE, draft: { ...THREE.draft, lunchboxId: "first" } }
  const EVERY_EDIT = [
    add({ ...RICE, id: "brown rice" }),
    step("rice", 5),
    typeGrams("rice", 200),
    typeKcal(800),
    lock("chicken"),
    remove("beans"),
    remove("rice"),
    remove("chicken"),
    remove("brown rice"),
    add(BEANS),
  ]

  test("keeps the link through every edit and undo, even with no food left", () => {
    let editor = LINKED
    for (const edit of EVERY_EDIT) {
      const next = run(editor, edit)
      assert.notEqual(next.draft, editor.draft)
      assert.equal(next.draft.lunchboxId, "first")
      editor = next
    }
    for (const _ of EVERY_EDIT) {
      editor = run(editor, UNDO)
      assert.equal(editor.draft.lunchboxId, "first")
    }
    assert.equal(editor.draft, LINKED.draft)
  })

  test("using it brings the draft as it is, whatever the goals, and nothing to undo", () => {
    const { draft } = run(LINKED, typeKcal(560), typeGrams("rice", 0), lock("chicken"))
    const other = { ...run(EMPTY, add(RICE), typeKcal(900)), unreadable: true, steppedId: "rice" }
    const used = editPot(other, { type: "use", draft }, OTHER_GOALS)
    assert.deepEqual(used, { draft, past: [], changed: true, unreadable: false })
    assert.equal(used.draft, draft)
    assert.equal(run(used, UNDO).draft, draft)
  })

  test("starting over drops the link", () => {
    assert.equal("lunchboxId" in run(LINKED, { type: "startOver" }).draft, false)
  })

  test("the saved draft has the link, and the saved pot does not", () => {
    assert.deepEqual(toSavedDraft(LINKED.draft), {
      ...toSavedPot(THREE.draft),
      lunchboxId: "first",
    })
    assert.equal("lunchboxId" in toSavedPot(LINKED.draft), false)
  })

  test("without a link the saved draft has no key for it, as when it is read back", () => {
    for (const draft of [THREE.draft, { ...THREE.draft, lunchboxId: undefined }]) {
      assert.equal("lunchboxId" in toSavedDraft(draft), false)
    }
  })
})

describe("the - and + buttons", () => {
  test("several taps on one food are one undo", () => {
    const stepped = run(THREE, ...Array.from({ length: 5 }, () => step("rice", 5)))
    assert.equal(getGrams(stepped).rice, 307)
    assert.equal(run(stepped, UNDO).draft, THREE.draft)
  })

  test("a tap on another food starts a new undo", () => {
    const rice = run(THREE, step("rice", 5))
    const both = run(rice, step("chicken", 5), step("chicken", 5))
    assert.equal(run(both, UNDO).draft, rice.draft)
  })

  test("any edit in between starts a new undo", () => {
    for (const between of [lock("beans"), typeGrams("rice", 200), typeKcal(700)]) {
      const before = run(THREE, step("rice", 5), between)
      const after = run(before, step("rice", 5))
      assert.equal(run(after, UNDO).draft, before.draft)
    }
    const undone = run(THREE, step("rice", 5), UNDO)
    assert.equal(run(undone, step("rice", 5), UNDO).draft, undone.draft)
  })

  test("they start from the grams on the screen and stop at 0", () => {
    const three = run(THREE, typeGrams("rice", 3))
    const zero = run(three, step("rice", -5))
    assert.equal(getGrams(zero).rice, 0)
    assert.equal(zero.problem, undefined)
    assert.equal(run(zero, step("rice", -5)).draft, zero.draft)
  })

  test("they stop at the most that fits, without a problem", () => {
    const near = run(THREE, typeGrams("rice", 505))
    const full = run(near, step("rice", 5))
    assert.equal(getGrams(full).rice, 508)
    assert.equal(full.problem, undefined)
    const again = run(full, step("rice", 5))
    assert.equal(again.draft, full.draft)
    assert.equal(again.problem, undefined)
  })

  test("they do nothing for a food alone or one that is not in the pot", () => {
    const alone = run(EMPTY, add(CHICKEN))
    for (const edit of [step("chicken", 5), step("chicken", -5), step("rice", 5)]) {
      const stepped = run(alone, edit)
      assert.equal(stepped.draft, alone.draft)
      assert.equal(stepped.problem, undefined)
    }
  })
})

describe("the problems", () => {
  test("a refused edit says why and leaves the history alone", () => {
    const alone = run(EMPTY, add(CHICKEN))
    const locked = run(THREE, lock("chicken"), lock("rice"), lock("beans"))
    for (const [editor, edit, problem] of [
      [alone, typeGrams("chicken", 0), { kind: "lastFood", id: "chicken" }],
      [alone, typeGrams("chicken", 900), { kind: "tooMuch", id: "chicken" }],
      [locked, typeGrams("rice", 100), { kind: "nothingAdjusts", id: "rice" }],
      [locked, typeKcal(100), { kind: "belowLocked" }],
    ] as const) {
      const refused = run(editor, edit)
      assert.deepEqual(refused.problem, problem)
      assert.equal(refused.draft, editor.draft)
      assert.equal(refused.past, editor.past)
    }
  })

  test("too many grams change the pot and can be undone", () => {
    const full = run(THREE, typeGrams("chicken", 900))
    assert.deepEqual(getGrams(full), { beans: 0, rice: 0, chicken: 409 })
    assert.deepEqual(full.problem, { kind: "tooMuch", id: "chicken" })
    const undone = run(full, UNDO)
    assert.equal(undone.draft, THREE.draft)
    assert.equal(undone.problem, undefined)
  })

  test("the next edit forgets the problem, even when it changes nothing", () => {
    const refused = run(THREE, lock("chicken"), typeKcal(100))
    assert.notEqual(refused.problem, undefined)
    assert.equal(run(refused, typeKcal(650)).problem, undefined)
    assert.equal(run(refused, typeKcal(700)).problem, undefined)
    const alone = run(EMPTY, add(CHICKEN), UNDO, typeKcal(700), UNDO)
    assert.equal(run({ ...alone, problem: { kind: "tooMuch" } }, UNDO).problem, undefined)
  })
})

describe("the goals", () => {
  test("new goals change an empty pot", () => {
    assert.deepEqual(followGoals(EMPTY.draft, OTHER_GOALS), {
      pot: { kcal: 800, proteinPerKcal: 0.1, foods: [] },
      kcalTyped: false,
    })
    const added = editPot(EMPTY, add(RICE), OTHER_GOALS)
    assert.equal(added.draft.pot.kcal, 800)
    assert.equal(added.draft.pot.proteinPerKcal, 0.1)
  })

  test("new goals leave a pot with food alone", () => {
    assert.equal(followGoals(THREE.draft, OTHER_GOALS), THREE.draft)
  })

  test("typed calories stay, but the protein still follows the goals", () => {
    const typed = run(EMPTY, typeKcal(700))
    assert.equal(typed.draft.kcalTyped, true)
    assert.deepEqual(followGoals(typed.draft, OTHER_GOALS), {
      pot: { kcal: 700, proteinPerKcal: 0.1, foods: [] },
      kcalTyped: true,
    })
    const emptied = run(typed, add(RICE), remove("rice"))
    assert.equal(followGoals(emptied.draft, OTHER_GOALS).pot.kcal, 700)
  })

  test("the calories that the pot already has are not typed ones", () => {
    assert.equal(run(EMPTY, typeKcal(650)).draft.kcalTyped, false)
    assert.equal(run(EMPTY, add(RICE)).draft.kcalTyped, false)
  })
})

describe("saving", () => {
  const edited = run(THREE, typeGrams("rice", 200), lock("chicken"), typeKcal(700))

  test("a saved pot comes back whole, and the next edit gives the same grams", () => {
    const saved = toSavedPot(edited.draft)
    assert.deepEqual(JSON.parse(JSON.stringify(saved)), saved)
    const restored = restorePot(saved, CATALOG)
    assert.deepEqual(restored, edited.draft)
    assert.ok(restored)
    const next = run({ ...EMPTY, draft: restored }, remove("beans"))
    assert.deepEqual(next.draft, run(edited, remove("beans")).draft)
  })

  test("only the id and what the person did are saved of a food", () => {
    const saved = toSavedPot(edited.draft)
    assert.deepEqual(Object.keys(saved), ["kcal", "kcalTyped", "proteinPerKcal", "foods"])
    assert.deepEqual(
      saved.foods.map((food) => Object.keys(food)),
      Array.from({ length: 3 }, () => ["id", "grams", "locked", "moved", "base"])
    )
    assert.deepEqual(
      saved.foods.map(({ id }) => id),
      ["beans", "rice", "chicken"]
    )
  })

  test("a pot with a food that is not in the catalog is not restored", () => {
    const withoutBeans = new Map([CHICKEN, RICE].map((food) => [food.id, food]))
    assert.equal(restorePot(toSavedPot(edited.draft), withoutBeans), undefined)
  })
})

describe("the status", () => {
  test("no food or one food is dividing, and two are adjusting", () => {
    assert.equal(getStatus(EMPTY), "dividing")
    assert.equal(getStatus(run(EMPTY, add(CHICKEN))), "dividing")
    assert.equal(getStatus(run(EMPTY, add(CHICKEN), add(RICE))), "adjusting")
    assert.equal(getStatus(run(THREE, lock("rice"))), "adjusting")
  })

  test("locked foods that do not reach the calories are short", () => {
    const alone = run(EMPTY, add(CHICKEN), lock("chicken"), typeKcal(800))
    assert.equal(getStatus(alone), "short")
    assert.equal(getStatus(run(alone, lock("chicken"))), "dividing")
  })

  test("locked foods that leave nothing for the others are full", () => {
    const full = run(EMPTY, add(CHICKEN), lock("chicken"), add(RICE))
    assert.deepEqual(getGrams(full), { rice: 0, chicken: 409 })
    assert.equal(getStatus(full), "lockedFull")
    assert.equal(getStatus(run(EMPTY, add(CHICKEN), lock("chicken"))), "lockedFull")
    // Less than half a gram is 0 g on the screen.
    const { pot } = full.draft
    const [rice, ...others] = pot.foods
    assert.ok(rice)
    assert.equal(
      getPotStatus({ ...pot, foods: [{ ...rice, grams: 0.4 }, ...others] }),
      "lockedFull"
    )
  })

  test("a food at 0 g beside one that is not locked is only adjusting", () => {
    assert.equal(getStatus(run(THREE, typeGrams("chicken", 900))), "adjusting")
    const oneLocked = run(THREE, typeGrams("chicken", 900)).draft.pot
    assert.equal(getPotStatus(toggleLock(oneLocked, "rice")), "adjusting")
  })
})
