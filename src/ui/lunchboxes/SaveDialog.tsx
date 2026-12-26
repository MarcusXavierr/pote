import { useEffect, useRef, useState } from "react"
import type { Food } from "../../core/domain/food"
import type { Goals } from "../../core/domain/goals"
import { type Lunchbox, type LunchboxMeal, suggestMeal } from "../../core/domain/lunchbox"
import { getTotals } from "../../core/domain/pot"
import { type PotDraft, toSavedPot } from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Choice } from "../Choice"
import { Dialog, type DialogHandle } from "../Dialog"
import { FoodSwatch } from "../FoodSwatch"
import { formatWhole } from "../formatWhole"
import { PotMiniature } from "../pot/PotMiniature"
import { useToast } from "../Toast"
import { describeFailure } from "./explainFailure"
import { getMealName } from "./getMealName"
import { getNamedFoods } from "./getNamedFoods"
import { PotCalories, PotMacros } from "./PotNumbers"
import { useLunchboxName } from "./useLunchboxName"
import { useSaveLunchbox } from "./useLunchboxes"

type SaveDialogProps = {
  /** The one the pot came from, which is updated. Undefined for a new one. */
  lunchbox: Lunchbox | undefined
  draft: PotDraft
  foods: ReadonlyMap<string, Food>
  /** Null when there are none. */
  goals: Goals | null
  /** Gets the pot that was saved, which now comes from its lunchbox. The dialog closes after it. */
  onSaved: (draft: PotDraft) => void
  onClosed: () => void
}

const MEALS = ["lunch", "dinner", "any"] as const

/**
 * The lunchbox to update: the one from the opening, while the pot in the dialog comes from it. Another tab can put the
 * pot of another lunchbox here, and it must not replace the one whose name is in the form.
 */
function useOriginal(lunchbox: Lunchbox | undefined, potLunchboxId: string | undefined) {
  const [opened] = useState(lunchbox)
  return opened?.id === potLunchboxId ? opened : undefined
}

/** The text of the title and of the button. `keepLabel` holds the one that was pressed, for while the dialog closes. */
function useLabel(isUpdate: boolean) {
  const [kept, setKept] = useState<string>()
  const label = kept ?? (isUpdate ? m.lunchbox_update() : m.lunchbox_save())
  return { label, keepLabel: () => setKept(label) }
}

/** Saves the pot as a lunchbox, with a name and a meal. It says that it did after it closed. */
export function SaveDialog({ lunchbox, draft, foods, goals, onSaved, onClosed }: SaveDialogProps) {
  // One for each opening, so that a second tap or a second try never saves two.
  const [newId] = useState(() => crypto.randomUUID())
  const name = useLunchboxName(lunchbox?.name)
  const [meal, setMeal] = useState<LunchboxMeal>(
    () => lunchbox?.meal ?? suggestMeal(draft.pot.kcal, goals)
  )
  const { pot, lunchboxId } = draft
  const original = useOriginal(lunchbox, lunchboxId)
  const namedFoods = getNamedFoods(pot, foods)
  const saveLunchbox = useSaveLunchbox()
  const showToast = useToast()
  const dialog = useRef<DialogHandle>(null)
  // From the first try until one fails, so that one opening never saves twice.
  const isSaving = useRef(false)
  const isClosed = useRef(false)
  const done = useRef<string>(undefined)
  const { label, keepLabel } = useLabel(original !== undefined)

  // `Dialog` already opened, with the focus on its X. It stays there when the form comes filled in, because the
  // keyboard of a phone would cover it.
  const { input } = name
  useEffect(() => {
    if (input.current?.value === "") input.current.focus()
  }, [input])

  // The toast would show inside the dialog and then jump out of it. The person can close it before the save ends.
  function announce() {
    if (isClosed.current && done.current) showToast({ tone: "neutral", message: done.current })
  }

  function handleClosed() {
    isClosed.current = true
    onClosed()
    announce()
  }

  async function save() {
    if (isSaving.current) return
    const typedName = name.getName()
    if (!typedName) return
    isSaving.current = true
    const result = await saveLunchbox(
      { name: typedName, meal, pot: toSavedPot(draft) },
      { original, newId }
    ).catch(() => "refused" as const)
    if (result === "refused" || result === "unreadable") {
      isSaving.current = false
      showToast({ tone: "error", message: describeFailure(result) })
      return
    }
    keepLabel()
    done.current = result.isNew ? m.lunchbox_was_saved() : m.lunchbox_was_updated()
    onSaved({ ...draft, lunchboxId: result.id })
    dialog.current?.close()
    announce()
  }

  return (
    <Dialog
      ref={dialog}
      title={label}
      action={
        <Button
          type="submit"
          variant="primary"
          size="large"
          icon="check"
          // Another tab can empty the pot meanwhile.
          disabled={getTotals(pot.foods).grams === 0}
        >
          {label}
        </Button>
      }
      onSubmit={save}
      onClosed={handleClosed}
    >
      <div className="bg-brand-tint flex items-center gap-4 rounded-lg p-3.5 max-[22.5rem]:gap-3 sm:gap-6 sm:p-4">
        <PotMiniature
          foods={namedFoods}
          // Smaller on the narrowest phones, so that the macros stay two by two.
          className="h-21 w-30 flex-none max-[22.5rem]:h-17 max-[22.5rem]:w-24 sm:h-27.5 sm:w-41"
        />
        <div className="flex min-w-0 flex-col gap-1.5 sm:gap-2">
          <PotCalories pot={pot} look="dialog" />
          <PotMacros pot={pot} look="dialog" />
        </div>
      </div>
      <div className="mt-5 sm:mt-6">{name.field}</div>
      <div className="mt-5 sm:mt-6">
        <Choice
          legend={m.lunchbox_meal()}
          name="meal"
          options={MEALS.map((value) => ({ value, label: getMealName(value) }))}
          value={meal}
          onChange={setMeal}
        />
      </div>
      <div className="border-line mt-5 border-t-2 pt-5 sm:mt-6 sm:pt-6">
        <h3 className="text-label">{m.lunchbox_foods()}</h3>
        <ul className="mt-2.5 flex flex-col gap-2">
          {namedFoods.map((food) => (
            <li key={food.id} className="text-label flex items-start gap-2.5">
              <FoodSwatch swatch={food.swatch} className="mt-1 size-3 flex-none" />
              <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{food.name}</span>{" "}
              <span className="flex-none tabular-nums">
                {formatWhole(food.grams)} {m.unit_grams()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  )
}
