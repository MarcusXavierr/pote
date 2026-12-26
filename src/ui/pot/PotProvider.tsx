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
  type PotDraft,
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

/** An unchanged pot from a link. */
type OpenLink = {
  /** What the address has. */
  m: string
  /** The ones it was opened with. */
  goals: Goals | null
  editor: PotEditor
}

type PotState = {
  /** The person's own pot. Null until `usePot` opens the saved one. */
  own: PotEditor | null
  /** It is over the person's own, which stays as it is. The first change makes it their own. */
  link: OpenLink | null
  /** The last `m` of the address that is the person's own whatever it says: written by this page, or refused. */
  ownM: string | undefined
  /** How the last save of the person's own ended. */
  saved: { draft: PotDraft; isStored: boolean } | undefined
  /** The one in the query that this page opened or saved. Another one there comes from another page. */
  stored: StoredPot
  /** Changes when another pot comes to the screen, and not when the person edits it. */
  opening: number
}

type PotAction =
  | { type: "open"; editor: PotEditor; stored: StoredPot }
  | { type: "openLink"; link: OpenLink }
  /** Shows the person's own again, for the address that has this. */
  | { type: "showOwn"; m: string | undefined }
  | { type: "wroteAddress"; m: string | undefined }
  | { type: "saved"; draft: PotDraft; stored: StoredPot }
  | { type: "notSaved"; draft: PotDraft }
  | { type: "edit"; edit: PotEdit; goals: Goals | null }

type PotContextValue = PotState & { dispatch: Dispatch<PotAction> }

const PotContext = createContext<PotContextValue | null>(null)

/**
 * Holds the pot being edited and its history, and the one of a link over it. It goes above the pages, so that a visit
 * to the goals does not lose them. It saves each change, and shows what an edit ran into. Screens use `usePot`.
 */
export function PotProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, {
    own: null,
    link: null,
    ownM: undefined,
    saved: undefined,
    stored: undefined,
    opening: 0,
  })
  const { own } = state
  const editor = getShown(state)
  const queryClient = useQueryClient()
  const { potDraftStore } = usePorts()
  const showToast = useToast()
  const failedToSave = useRef(false)

  const draft = own?.changed ? own.draft : undefined
  useEffect(() => {
    if (!draft) return
    const saving = toSavedDraft(draft)
    potDraftStore.save(saving).then(
      () => {
        dispatch({
          type: "saved",
          draft,
          stored: queryClient.setQueryData<SavedDraft>(POT_DRAFT_KEY, saving),
        })
        failedToSave.current = false
      },
      () => {
        dispatch({ type: "notSaved", draft })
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

/** Only for `usePot` and `potAddress.tsx`. */
export function usePotEditor() {
  const context = useContext(PotContext)
  if (!context) throw new Error("usePot needs a PotProvider above it")
  return context
}

/** The pot on the screen. */
export const getShown = ({ link, own }: Pick<PotState, "link" | "own">) => link?.editor ?? own

function reduce(state: PotState, action: PotAction): PotState {
  switch (action.type) {
    case "open":
      return {
        ...state,
        own: action.editor,
        stored: action.stored,
        opening: state.link ? state.opening : state.opening + 1,
      }
    case "openLink":
      return { ...state, link: action.link, opening: state.opening + 1 }
    case "showOwn":
      return {
        ...state,
        link: null,
        ownM: action.m,
        opening: state.link ? state.opening + 1 : state.opening,
      }
    case "wroteAddress":
      return { ...state, ownM: action.m }
    case "saved":
      return {
        ...state,
        stored: action.stored,
        saved: { draft: action.draft, isStored: true },
      }
    case "notSaved":
      return { ...state, saved: { draft: action.draft, isStored: false } }
    case "edit": {
      const shown = getShown(state)
      if (!shown) return state
      const editor = editPot(shown, action.edit, action.goals)
      if (!state.link) return { ...state, own: editor }
      // What was refused leaves it the pot of the link.
      if (!editor.changed) return { ...state, link: { ...state.link, editor } }
      return { ...state, own: editor, link: null, ownM: state.link.m }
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
