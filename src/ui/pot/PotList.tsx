import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import { type ReactNode, type Ref, useRef } from "react"
import type { Food } from "../../core/domain/food"
import { getTotals, type Pot } from "../../core/domain/pot"
import { getPotStatus, type PotEdit } from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition, getExitTransition } from "../animation"
import { Button } from "../Button"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { Placeholder } from "../Placeholder"
import { useSlidingItems } from "../useSlidingItems"
import { WhileReading } from "../WhileReading"
import { PotRow } from "./PotRow"

type PotListProps = {
  pot: Pot
  foods: ReadonlyMap<string, Food>
  unreadable: boolean
  canUndo: boolean
  onEdit: (edit: PotEdit) => void
}

/** The foods of the pot, newest first. */
export function PotList({ pot, foods, unreadable, canUndo, onEdit }: PotListProps) {
  const title = useRef<HTMLHeadingElement>(null)
  const isEmpty = pot.foods.length === 0
  const { list, box } = useSlidingItems<HTMLDivElement>(pot.foods.map(({ food }) => food.id))
  const rows = pot.foods.flatMap((item) => {
    const food = foods.get(item.food.id)
    return food ? [{ item, food }] : []
  })

  function remove(id: string) {
    onEdit({ type: "remove", id })
    // The button goes away with the row.
    title.current?.focus({ preventScroll: true })
  }

  return (
    <ListFrame
      titleRef={title}
      line={explainStatus(pot)}
      onUndo={canUndo ? () => onEdit({ type: "undo" }) : undefined}
    >
      {unreadable && <Notice>{m.pot_unreadable()}</Notice>}
      <div ref={box} className={`relative ${WELL} ${isEmpty ? "" : "bg-surface-sunken"}`}>
        <ul ref={list} className="relative">
          <AnimatePresence initial={false}>
            {rows.map(({ item, food }) => (
              <Row key={food.id}>
                <PotRow
                  pot={pot}
                  item={item}
                  food={food}
                  onEdit={onEdit}
                  onRemove={() => remove(food.id)}
                />
              </Row>
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </ListFrame>
  )
}

/**
 * A row that enters from a little above and leaves the same way. The `<li>` is what slides to make room, and what
 * is in it fades, so that two animations never write to the same element.
 */
function Row({ children }: { children: ReactNode }) {
  const isPresent = useIsPresent()
  return (
    // While it leaves it is only a picture: nobody reaches it, and it takes no room.
    <li
      inert={!isPresent}
      aria-hidden={!isPresent}
      className={`p-1 ${isPresent ? "relative" : "absolute inset-x-0"}`}
    >
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0, transition: getEnterTransition() }}
        exit={{ opacity: 0, y: -6, transition: getExitTransition() }}
      >
        {children}
      </motion.div>
    </li>
  )
}

/** The list while the pot is being read. */
export function LoadingPotList() {
  return (
    <ListFrame line={<WhileReading className="h-3.5 w-60">{m.pot_dividing()}</WhileReading>}>
      <div className={`noscript:hidden bg-surface-sunken ${WELL}`}>
        {["first", "second"].map((row) => (
          <div key={row} className="p-1">
            <div className="bg-surface flex items-center gap-3 rounded-md p-4">
              <Placeholder className="size-9 flex-none" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Placeholder className="h-4 w-2/5" />
                <Placeholder className="h-3 w-3/5" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </ListFrame>
  )
}

/** Each row has the other half of the space around it. */
const WELL = "@container/pot rounded-lg p-1"

type ListFrameProps = {
  titleRef?: Ref<HTMLHeadingElement>
  /** Explains how the grams divide themselves. */
  line: ReactNode
  /** Undefined when there is nothing to undo. */
  onUndo?: () => void
  children: ReactNode
}

const ListFrame = ({ titleRef, line, onUndo, children }: ListFrameProps) => (
  <section aria-labelledby="pot-list" className="flex flex-col gap-3">
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 id="pot-list" ref={titleRef} tabIndex={-1} className="text-section">
          {m.pot_title()}
        </h2>
        <Button
          variant="secondary"
          size="icon"
          icon="undo"
          aria-disabled={!onUndo}
          // Taller than the title, it would push away the line below. The margins leave the row as tall as the title, and
          // are not the same because the middle of the letters is not the middle of their line.
          className="-mt-2.5 -mb-2.25 flex-none sm:px-[18px]"
          onClick={onUndo}
        >
          <span className="max-sm:sr-only">{m.pot_undo()}</span>
        </Button>
      </div>
      {/* On a phone it goes below the button, which is taller than the title. */}
      <output className="text-support text-ink-muted mt-1.5 block text-pretty sm:mt-0">
        {line}
      </output>
    </div>
    {children}
  </section>
)

function explainStatus(pot: Pot): string {
  switch (getPotStatus(pot)) {
    case "dividing":
      return m.pot_dividing()
    case "adjusting":
      return m.pot_adjusting()
    case "short":
      return m.pot_short({ kcal: formatWhole(getTotals(pot.foods).kcal) })
    case "lockedFull":
      return m.pot_locked_full()
  }
}
