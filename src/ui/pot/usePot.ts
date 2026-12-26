import { useQuery } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import type { Food } from "../../core/domain/food"
import type { Goals } from "../../core/domain/goals"
import { startPot } from "../../core/domain/pot"
import {
  followGoals,
  type PotDraft,
  type PotEdit,
  type PotEditor,
  restorePot,
} from "../../core/domain/potEditor"
import { useFoods } from "../foods/useFoods"
import { useGoals } from "../goals/useGoals"
import { usePorts } from "../ports"
import { getShown, POT_DRAFT_KEY, type StoredPot, usePotEditor } from "./PotProvider"

export type PotView =
  /** What the pot needs is still being read. */
  | { status: "loading"; draft?: undefined; opening: number }
  | {
      status: "ready"
      draft: PotDraft
      /** By id. The names and colors come from here, because the pot does not have them. */
      foods: ReadonlyMap<string, Food>
      /** Null when there are none, or when they cannot be read. */
      goals: Goals | null
      /** There is a saved pot that could not be read, and this empty one did not replace it yet. */
      unreadable: boolean
      canUndo: boolean
      /** The `key` of what animates the edits, so that another pot that opens in its place appears still. */
      opening: number
      edit: (edit: PotEdit) => void
    }

/**
 * The pot being edited, or the one of a link while nobody changes it. The first screen that uses it opens the saved
 * one. When another tab saves a newer pot, or Back restores a page that was left before the last change, the saved one
 * opens again without the history. Under the pot of a link all this goes on without being seen.
 */
export function usePot(): PotView {
  const { own, link, opening, dispatch } = usePotEditor()
  const editor = getShown({ own, link })
  const unopened = useUnopenedPot()
  const saved = unopened?.saved
  const { goals, isReadingGoals, foods, hasFoods } = usePotData()

  // Without the foods, a pot has no names, and a saved one cannot even be opened.
  const hasFood = [own?.draft.pot, saved].some((pot) => pot && pot.foods.length > 0)
  const isWaiting = isReadingGoals || (hasFood && !hasFoods)
  const isOpening = unopened?.isRead && !isWaiting

  useEffect(() => {
    if (isOpening) {
      dispatch({ type: "open", editor: openEditor(saved, foods, goals), stored: saved })
    }
  }, [isOpening, saved, foods, goals, dispatch])

  if (!editor || isWaiting) return { status: "loading", opening }
  return {
    status: "ready",
    draft: followGoals(editor.draft, goals),
    foods,
    goals,
    unreadable: editor.unreadable,
    canUndo: editor.past.length > 0,
    opening,
    edit: (edit) => dispatch({ type: "edit", edit, goals }),
  }
}

/** What opens a pot. */
export function usePotData() {
  const goals = useGoals()
  const { data: list } = useFoods()
  const foods = useMemo(() => new Map(list?.map((food) => [food.id, food])), [list])
  return {
    // Goals that cannot be read count as no goals. They are tried again in the background.
    goals: goals.data ?? null,
    isReadingGoals: goals.isPending && goals.errorUpdateCount === 0,
    foods,
    hasFoods: list !== undefined,
  }
}

/** The saved pot, or undefined when the one being edited is already the newest. */
function useUnopenedPot(): { saved: StoredPot; isRead: boolean } | undefined {
  const { own, stored } = usePotEditor()
  const { potDraftStore } = usePorts()
  const { data: saved, isPending } = useQuery({
    queryKey: POT_DRAFT_KEY,
    // It reads again when the person comes back to the page. An equal pot stays the same object.
    queryFn: () => potDraftStore.read(),
    gcTime: Infinity,
  })
  if (own && (!saved || saved === stored)) return undefined
  return { saved, isRead: !isPending }
}

function openEditor(
  saved: StoredPot,
  foods: ReadonlyMap<string, Food>,
  goals: Goals | null
): PotEditor {
  const restored = saved && restorePot(saved, foods)
  return {
    draft: restored
      ? { ...restored, lunchboxId: saved.lunchboxId }
      : { pot: startPot(goals), kcalTyped: false },
    past: [],
    changed: false,
    unreadable: saved !== null && !restored,
  }
}
