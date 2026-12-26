import type { Goals } from "./goals.ts"
import {
  addFood,
  changeGrams,
  changeKcal,
  getGramsRange,
  type Ingredient,
  type Pot,
  type PotChange,
  type PotFood,
  type PotProblem,
  reachesKcal,
  removeFood,
  startPot,
  toggleLock,
} from "./pot.ts"

/** The pot being edited, as it is saved and as "Desfazer" brings it back. */
export type PotDraft = {
  pot: Pot
  /** False while the calories are the suggested ones. */
  kcalTyped: boolean
  /** The lunchbox it came from, which saving updates. It may no longer exist. */
  lunchboxId?: string
}

export type PotEdit =
  | { type: "add"; food: Ingredient }
  | { type: "remove" | "toggleLock"; id: string }
  /** The - and + buttons. It stops at the limits, without a problem. */
  | { type: "step"; id: string; by: 5 | -5 }
  /** Whole, 0 or more. */
  | { type: "typeGrams"; id: string; grams: number }
  /** Whole and above 0. */
  | { type: "typeKcal"; kcal: number }
  | { type: "undo" }
  /** An empty pot, from no lunchbox. "Desfazer" does not cover this one and `use`: they clear the history. */
  | { type: "startOver" }
  /** Puts a lunchbox in the place of the pot, exactly as it was saved. Saving the pot uses it too, to tie the two. */
  | { type: "use"; draft: PotDraft }

export type PotEditor = {
  draft: PotDraft
  past: readonly PotDraft[]
  /** The food of the last - or +, whose taps in a row are one step of the history. */
  steppedId?: string
  /** False until the first change, so that loading a pot does not save it. */
  changed: boolean
  /** The saved pot could not be read. Until the first change. */
  unreadable: boolean
  /** What the last edit ran into, and in which food. */
  problem?: { kind: PotProblem; id?: string }
}

/** `goals` are the ones of now, which an empty pot follows. */
export function editPot(editor: PotEditor, edit: PotEdit, goals: Goals | null): PotEditor {
  if (edit.type === "undo") return undo(editor)
  if (edit.type === "startOver") return replaceDraft({ pot: startPot(goals), kcalTyped: false })
  if (edit.type === "use") return replaceDraft(edit.draft)
  const before = followGoals(editor.draft, goals)
  const { pot, problem: kind } = change(before.pot, edit)
  const problem = kind && ("id" in edit ? { kind, id: edit.id } : { kind })
  if (pot === before.pot) return { ...editor, problem }

  const steppedId = edit.type === "step" ? edit.id : undefined
  const continuesStep = steppedId !== undefined && steppedId === editor.steppedId
  return {
    draft: { ...before, pot, kcalTyped: before.kcalTyped || edit.type === "typeKcal" },
    past: continuesStep ? editor.past : [...editor.past, before],
    steppedId,
    changed: true,
    unreadable: false,
    problem,
  }
}

const replaceDraft = (draft: PotDraft): PotEditor => ({
  draft,
  past: [],
  changed: true,
  unreadable: false,
})

function undo(editor: PotEditor): PotEditor {
  const draft = editor.past.at(-1)
  if (!draft) return { ...editor, problem: undefined }
  return { draft, past: editor.past.slice(0, -1), changed: true, unreadable: false }
}

function change(
  pot: Pot,
  edit: Exclude<PotEdit, { type: "undo" | "startOver" | "use" }>
): PotChange {
  switch (edit.type) {
    case "add": {
      const isThere = pot.foods.some(({ food }) => food.id === edit.food.id)
      return { pot: isThere ? pot : addFood(pot, edit.food) }
    }
    case "remove":
      return { pot: removeFood(pot, edit.id) }
    case "toggleLock":
      return { pot: toggleLock(pot, edit.id) }
    case "step":
      return changeGrams(pot, edit.id, getSteppedGrams(pot, edit))
    case "typeGrams":
      return changeGrams(pot, edit.id, edit.grams)
    case "typeKcal":
      return changeKcal(pot, edit.kcal)
  }
}

/** From the grams on the screen, and not from the exact ones. */
function getSteppedGrams(pot: Pot, { id, by }: { id: string; by: number }): number {
  const item = pot.foods.find(({ food }) => food.id === id)
  const { min, max } = getGramsRange(pot, id)
  return Math.min(Math.max(Math.round(item?.grams ?? 0) + by, min), max)
}

/** An empty pot takes what new goals ask for, except typed calories. One with food stays as it is. */
export function followGoals(draft: PotDraft, goals: Goals | null): PotDraft {
  if (draft.pot.foods.length !== 0) return draft
  const pot = startPot(goals)
  return { ...draft, pot: draft.kcalTyped ? { ...pot, kcal: draft.pot.kcal } : pot }
}

/** Without the calories and nutrients of the foods, which come from the catalog. */
export type SavedPot = Pick<Pot, "kcal" | "proteinPerKcal"> & {
  kcalTyped: boolean
  /** In the order of the list. */
  foods: ({ id: string } & Omit<PotFood, "food">)[]
}

export function toSavedPot({ pot, kcalTyped }: PotDraft): SavedPot {
  return {
    kcal: pot.kcal,
    kcalTyped,
    proteinPerKcal: pot.proteinPerKcal,
    foods: pot.foods.map(({ food, grams, locked, moved, base }) => ({
      id: food.id,
      grams,
      locked,
      moved,
      base,
    })),
  }
}

/** The pot being edited as it is stored. */
export type SavedDraft = SavedPot & Pick<PotDraft, "lunchboxId">

export const toSavedDraft = (draft: PotDraft): SavedDraft => ({
  ...toSavedPot(draft),
  // Never the key with undefined, which JSON drops: the draft read back would look like one of another tab.
  ...(draft.lunchboxId !== undefined && { lunchboxId: draft.lunchboxId }),
})

/** Without the lunchbox it came from. Undefined when a food is not in the catalog. */
export function restorePot(
  { kcal, kcalTyped, proteinPerKcal, foods }: SavedPot,
  catalog: ReadonlyMap<string, Ingredient>
): PotDraft | undefined {
  const restored = foods.flatMap(({ id, ...item }) => {
    const food = catalog.get(id)
    return food ? [{ food, ...item }] : []
  })
  if (restored.length !== foods.length) return undefined
  return { pot: { kcal, proteinPerKcal, foods: restored }, kcalTyped }
}

export type PotStatus =
  /** No food, or one: nothing to say but that the grams divide themselves. */
  | "dividing"
  /** Changing a food makes the others adjust. */
  | "adjusting"
  /** The foods add up to less than the pot, because nothing unlocked can take the rest. */
  | "short"
  /** The locked foods leave nothing for the others. */
  | "lockedFull"

export function getPotStatus(pot: Pot): PotStatus {
  const { foods } = pot
  if (foods.length === 0) return "dividing"
  if (!reachesKcal(pot)) return "short"
  const isUsed = foods.every(({ locked, grams }) => locked || Math.round(grams) === 0)
  if (isUsed && foods.some(({ locked }) => locked)) return "lockedFull"
  return foods.length === 1 ? "dividing" : "adjusting"
}
