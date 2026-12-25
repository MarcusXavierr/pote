import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import { type ReactNode, type Ref, useRef, useState } from "react"
import type { Food } from "../../core/domain/food"
import { getTotals, type Pot } from "../../core/domain/pot"
import { getPotStatus, type PotEdit } from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition, getExitTransition } from "../animation"
import { Button } from "../Button"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { Placeholder } from "../Placeholder"
import { WhileReading } from "../WhileReading"
import { PotRow } from "./PotRow"
import { useSlidingRows } from "./useSlidingRows"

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
  const [hadFood, setHadFood] = useState(!isEmpty)
  if (!isEmpty && !hadFood) setHadFood(true)
  const { list, box } = useSlidingRows<HTMLDivElement>(pot.foods.map(({ food }) => food.id))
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
      <div ref={box} className={`relative ${WELL}`}>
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
        {isEmpty && (
          // After the last food, it waits for that row to leave, or two texts would overlap.
          <motion.div
            initial={hadFood && { opacity: 0 }}
            animate={{ opacity: 1, transition: getMessageTransition() }}
          >
            <EmptyMessage />
          </motion.div>
        )}
      </div>
    </ListFrame>
  )
}

const getMessageTransition = () => ({
  ...getEnterTransition(),
  delay: getExitTransition().duration,
})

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
      <div className={WELL}>
        <div className="noscript:block hidden">
          <EmptyMessage />
        </div>
        <div className="noscript:hidden">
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
      </div>
    </ListFrame>
  )
}

/** Each row has the other half of the space around it. */
const WELL = "bg-surface-sunken @container/pot rounded-lg p-1"

const EmptyMessage = () => (
  <p className="text-body text-ink-muted px-4 py-12 text-center text-balance">{m.pot_empty()}</p>
)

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
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 id="pot-list" ref={titleRef} tabIndex={-1} className="text-section">
          {m.pot_title()}
        </h2>
        <output className="text-support text-ink-muted block text-pretty">{line}</output>
      </div>
      <Button
        variant="secondary"
        size="icon"
        icon="undo"
        aria-disabled={!onUndo}
        className="flex-none sm:px-[18px]"
        onClick={onUndo}
      >
        <span className="max-sm:sr-only">{m.pot_undo()}</span>
      </Button>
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
