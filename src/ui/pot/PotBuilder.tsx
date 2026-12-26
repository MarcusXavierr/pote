import { useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { FoodSearch } from "../foods/FoodSearch"
import { SaveDialog } from "../lunchboxes/SaveDialog"
import { useLunchbox } from "../lunchboxes/useLunchboxes"
import { CaloriesCard, LoadingCaloriesCard } from "./CaloriesCard"
import { LoadingPotList, PotList } from "./PotList"
import { LoadingPotPanel, PotPanel } from "./PotPanel"
import { PotAddress, usePotAddress } from "./potAddress"
import { usePot } from "./usePot"

/**
 * Whether the pot on the screen took the place of the loading page, and not of another pot. False when the page opened
 * with the pot, as after a visit to the goals.
 */
function useIsAfterReading(isReady: boolean, opening: number) {
  const [first, setFirst] = useState<number | null | undefined>(isReady ? null : undefined)
  if (isReady && first === undefined) setFirst(opening)
  return opening === first
}

/** The page where a pot is built: its drawing, its calories, the search and the foods in it. */
export function PotBuilder() {
  const view = usePot()
  const list = useRef<HTMLDivElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  // The title, the button and the dialog follow it. They wait for it, or they would change under the finger.
  const { lunchbox, isReading } = useLunchbox(view.draft?.lunchboxId)
  const isOpen = view.status === "ready" && !isReading
  // While the address asks for another pot, this one is not the one to show.
  const { isSettled } = usePotAddress()
  const isReady = isOpen && isSettled
  const isAfterReading = useIsAfterReading(isReady, view.opening)
  // Each tap on the button opens a new dialog, even while the last one is still closing.
  const [saveDialog, setSaveDialog] = useState({ id: 0, isOpen: false })

  function closeSaveDialog(closedId: number) {
    setSaveDialog((last) => (last.id === closedId ? { ...last, isOpen: false } : last))
    // The browser gives the focus back to the button, except when a pot from another tab renewed it meanwhile.
    if (document.activeElement === document.body) saveButton.current?.focus()
  }

  function showRow(id: string) {
    const row = list.current?.querySelector<HTMLElement>(`[data-food="${CSS.escape(id)}"]`)
    if (!row) return
    row.scrollIntoView({ block: "center" })
    // Only for now, or a tap on an empty part of any row would focus it. The grams would open the keyboard.
    row.tabIndex = -1
    row.addEventListener("blur", () => row.removeAttribute("tabindex"), { once: true })
    row.focus({ preventScroll: true })
  }

  return (
    <>
      {/* On a phone the question about the oil opens above what the person taps in the search and in the list. The
      browser then holds those still, and not this, unless the person is using this. */}
      <div className="grid grid-cols-1 gap-7 not-focus-within:[overflow-anchor:none] lg:grid-cols-[minmax(0,1.11fr)_minmax(0,1fr)]">
        {isReady ? (
          <>
            <PotAddress />
            <PotPanel
              key={view.opening}
              name={lunchbox?.name}
              pot={view.draft.pot}
              foods={view.foods}
            />
            <CaloriesCard
              // The panel, next to it, has the number alone.
              key={`calories ${view.opening}`}
              pot={view.draft.pot}
              foods={view.foods}
              goals={view.goals}
              isAfterReading={isAfterReading}
              onEdit={view.edit}
              saveLabel={lunchbox ? m.lunchbox_update() : m.lunchbox_save()}
              onSave={() => setSaveDialog(({ id }) => ({ id: id + 1, isOpen: true }))}
              saveButtonRef={saveButton}
            />
          </>
        ) : (
          <>
            <LoadingPotPanel />
            <LoadingCaloriesCard />
          </>
        )}
      </div>
      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(21.5rem,3fr)_minmax(0,7fr)]">
        <FoodSearch
          pot={
            isReady
              ? {
                  has: (id) => view.draft.pot.foods.some(({ food }) => food.id === id),
                  add: (food) => view.edit({ type: "add", food }),
                  show: showRow,
                }
              : undefined
          }
        />
        <div ref={list}>
          {isReady ? (
            <PotList
              key={view.opening}
              pot={view.draft.pot}
              foods={view.foods}
              unreadable={view.unreadable}
              canUndo={view.canUndo}
              onEdit={view.edit}
            />
          ) : (
            <LoadingPotList />
          )}
        </div>
      </div>
      {/* Outside what `opening` renews, or a pot from another tab would close it and lose the name. */}
      {isOpen && saveDialog.isOpen && (
        <SaveDialog
          key={saveDialog.id}
          lunchbox={lunchbox}
          draft={view.draft}
          foods={view.foods}
          goals={view.goals}
          onSaved={(draft) => view.edit({ type: "use", draft })}
          onClosed={() => closeSaveDialog(saveDialog.id)}
        />
      )}
    </>
  )
}
