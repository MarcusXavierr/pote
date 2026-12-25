import { useQueryClient } from "@tanstack/react-query"
import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react"
import type { Goals } from "../../core/domain/goals"
import {
  editPot,
  type PotEdit,
  type PotEditor,
  type SavedDraft,
  toSavedDraft,
} from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { formatWhole } from "../formatWhole"
import { usePorts } from "../ports"
import { useToast } from "../Toast"

export const POT_DRAFT_KEY = ["potDraft"]

/** Null when nothing is saved, and undefined when it could not be read. */
export type StoredPot = SavedDraft | null | undefined

type PotState = {
  /** Null until `usePot` opens the saved pot. */
  editor: PotEditor | null
  /** The one in the query that this page opened or saved. Another one there comes from another page. */
  stored: StoredPot
  /** Changes when a saved pot opens, and not when the person edits it. */
  opening: number
}

type PotAction =
  | { type: "open"; editor: PotEditor; stored: StoredPot }
  | { type: "saved"; stored: StoredPot }
  | { type: "edit"; edit: PotEdit; goals: Goals | null }

type PotContextValue = PotState & { dispatch: Dispatch<PotAction> }

const PotContext = createContext<PotContextValue | null>(null)

/**
 * Holds the pot being edited and its history. It goes above the pages, so that a visit to the goals does not
 * lose them. It saves each change, and shows what an edit ran into. Screens use `usePot`.
 */
export function PotProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, {
    editor: null,
    stored: undefined,
    opening: 0,
  })
  const { editor } = state
  const queryClient = useQueryClient()
  const { potDraftStore } = usePorts()
  const showToast = useToast()
  const failedToSave = useRef(false)

  const draft = editor?.changed ? editor.draft : undefined
  useEffect(() => {
    if (!draft) return
    const saving = toSavedDraft(draft)
    potDraftStore.save(saving).then(
      () => {
        dispatch({
          type: "saved",
          stored: queryClient.setQueryData<SavedDraft>(POT_DRAFT_KEY, saving),
        })
        failedToSave.current = false
      },
      () => {
        // Once, and not at each change of a pot that cannot be saved.
        if (!failedToSave.current) showToast({ tone: "error", message: m.save_failed() })
        failedToSave.current = true
      }
    )
  }, [draft, potDraftStore, queryClient, showToast])

  // Each edit gives a new editor, so the same refused edit shows its toast again.
  useEffect(() => {
    if (!editor?.problem) return
    showToast({ tone: "error", message: explainProblem(editor, editor.problem) })
  }, [editor, showToast])

  const value = useMemo(() => ({ ...state, dispatch }), [state])
  return <PotContext value={value}>{children}</PotContext>
}

/** Only for `usePot`. */
export function usePotEditor() {
  const context = useContext(PotContext)
  if (!context) throw new Error("usePot needs a PotProvider above it")
  return context
}

function reduce(state: PotState, action: PotAction): PotState {
  switch (action.type) {
    case "open":
      return { editor: action.editor, stored: action.stored, opening: state.opening + 1 }
    case "saved":
      return { ...state, stored: action.stored }
    case "edit": {
      const { editor } = state
      return editor ? { ...state, editor: editPot(editor, action.edit, action.goals) } : state
    }
  }
}

function explainProblem({ draft }: PotEditor, { kind, id }: NonNullable<PotEditor["problem"]>) {
  switch (kind) {
    case "tooMuch": {
      const item = draft.pot.foods.find(({ food }) => food.id === id)
      return m.pot_too_much({ grams: formatWhole(item?.grams ?? 0) })
    }
    case "lastFood":
      return m.pot_last_food()
    case "nothingAdjusts":
      return m.pot_nothing_adjusts()
    case "belowLocked":
      return m.pot_below_locked()
  }
}
