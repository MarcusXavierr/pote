import { useRef } from "react"
import { FoodSearch } from "../foods/FoodSearch"
import { CaloriesCard, LoadingCaloriesCard } from "./CaloriesCard"
import { LoadingPotList, PotList } from "./PotList"
import { LoadingPotPanel, PotPanel } from "./PotPanel"
import { usePot } from "./usePot"

/** The page where a pot is built: its drawing, its calories, the search and the foods in it. */
export function PotBuilder() {
  const view = usePot()
  const list = useRef<HTMLDivElement>(null)
  const isReady = view.status === "ready"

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
            <PotPanel key={view.opening} pot={view.pot} foods={view.foods} />
            <CaloriesCard
              // The panel, next to it, has the number alone.
              key={`calories ${view.opening}`}
              pot={view.pot}
              foods={view.foods}
              goals={view.goals}
              onEdit={view.edit}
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
                  has: (id) => view.pot.foods.some(({ food }) => food.id === id),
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
              pot={view.pot}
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
    </>
  )
}
