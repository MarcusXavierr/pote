import * as motion from "motion/react-m"
import { type ReactNode, type Ref, useRef, useState } from "react"
import type { Food } from "../../core/domain/food"
import { getTotals, type Pot } from "../../core/domain/pot"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition } from "../animation"
import { IconButton } from "../Button"
import { FoodSwatch } from "../FoodSwatch"
import { formatWhole } from "../formatWhole"
import { Placeholder } from "../Placeholder"
import { FoodAmount } from "./FoodAmount"
import { LoadingPotTray, PotTray, type PotTrayFood } from "./PotTray"

type PotPanelProps = {
  /** Of the lunchbox it came from. Undefined for a pot that is not saved. */
  name: string | undefined
  pot: Pot
  foods: ReadonlyMap<string, Food>
}

/** The drawing of the pot, with its weight. A tap on a block explains it below the tray. */
export function PotPanel({ name, pot, foods }: PotPanelProps) {
  const title = useRef<HTMLHeadingElement>(null)
  const [tappedId, setTappedId] = useState<string>()
  const { grams } = getTotals(pot.foods)
  const potFoods = pot.foods.flatMap((item) => {
    const food = foods.get(item.food.id)
    return food ? [{ item, food }] : []
  })
  const tapped = potFoods.find(({ food }) => food.id === tappedId)
  const hasBlock = tapped && getTotals([tapped.item]).grams !== 0
  // So that the card stays closed if the block comes back.
  if (tappedId !== undefined && !hasBlock) setTappedId(undefined)

  function closeCard() {
    setTappedId(undefined)
    // The button goes away with the card.
    title.current?.focus({ preventScroll: true })
  }

  return (
    <PanelFrame
      titleRef={title}
      name={name}
      weight={
        grams !== 0 && (
          <p className={WEIGHT}>
            <span className="sr-only">{m.pot_weight()} </span>
            {formatWhole(grams)} {m.unit_grams()}
          </p>
        )
      }
    >
      <PotTray
        foods={potFoods}
        tappedId={tappedId}
        onTap={(id) => setTappedId(id === tappedId ? undefined : id)}
      />
      <BelowTray isOpen={grams !== 0}>
        {tapped ? <FoodCard {...tapped} onClose={closeCard} /> : grams !== 0 && m.pot_hint()}
      </BelowTray>
    </PanelFrame>
  )
}

/** The panel while the pot is being read. */
export const LoadingPotPanel = () => (
  <PanelFrame
    weight={
      <p className={`noscript:hidden ${WEIGHT}`}>
        <Placeholder className="h-4 w-11 align-middle" />
      </p>
    }
  >
    <LoadingPotTray />
    <BelowTray isOpen className="noscript:hidden">
      <Placeholder className="h-3.5 w-3/4" />
    </BelowTray>
  </PanelFrame>
)

const WEIGHT = "text-label text-ink-brand flex-none font-bold tabular-nums"
type BelowTrayProps = { isOpen: boolean; className?: string; children: ReactNode }

/**
 * The place of the hint and of the card, as tall as the card, so that a tap on a block moves nothing. Closed, the
 * tray takes its space, and the panel keeps its height.
 */
const BelowTray = ({ isOpen, className = "", children }: BelowTrayProps) => (
  <div
    className={`grid transition-[grid-template-rows] duration-250 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"} ${className}`}
  >
    <div className="min-h-0">
      <div className="text-support text-ink-brand grid min-h-19 items-center pt-4">{children}</div>
    </div>
  </div>
)

type PanelFrameProps = {
  titleRef?: Ref<HTMLHeadingElement>
  name?: string
  weight: ReactNode
  children: ReactNode
}

const PanelFrame = ({ titleRef, name, weight, children }: PanelFrameProps) => (
  <section
    aria-labelledby="pot-panel"
    className="bg-brand-tint overflow-clip rounded-xl p-4.5 sm:p-7"
  >
    <div className="mb-4.5 flex items-baseline justify-between gap-3 sm:mb-6">
      <h1
        id="pot-panel"
        ref={titleRef}
        tabIndex={-1}
        // The padding is for the ends of the letters, taller than the line, which the cut would take too.
        className="text-title -my-1 min-w-0 truncate py-1 max-sm:text-[1.375rem]"
      >
        {name ?? m.builder_title()}
      </h1>
      {weight}
    </div>
    {/* The smallest tray and the place below it. */}
    <div className="flex min-h-86.5 flex-col sm:min-h-104 lg:min-h-126">{children}</div>
  </section>
)

const FoodCard = ({ item, food, onClose }: PotTrayFood & { onClose: () => void }) => (
  <motion.div
    initial={{ opacity: 0, y: 4 }}
    animate={{ opacity: 1, y: 0, transition: getEnterTransition() }}
    className="bg-surface shadow-card flex min-h-15 items-center gap-3 rounded-md py-2 ps-4 pe-2"
  >
    <FoodSwatch swatch={food.swatch} className="size-7 flex-none" />
    <div className="min-w-0 flex-1">
      <p className="text-body text-ink leading-tight font-extrabold wrap-anywhere">{food.name}</p>
      <p className="text-support text-ink-muted leading-tight">
        <FoodAmount item={item} />
      </p>
    </div>
    <IconButton label={m.close()} icon="close" className="flex-none" onClick={onClose} />
  </motion.div>
)
