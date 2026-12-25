import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import { type ReactNode, useState } from "react"
import type { Food } from "../../core/domain/food"
import type { PotFood } from "../../core/domain/pot"
import { type Block, layoutPot } from "../../core/domain/potLayout"
import { m } from "../../paraglide/messages.js"
import {
  getEnterTransition,
  getExitTransition,
  getLateEnterTransition,
  getMoveTransition,
} from "../animation"
import { FoodAmount } from "./FoodAmount"
import { toPlace } from "./toPlace"

export type PotTrayFood = {
  item: PotFood
  /** The one of the catalog, with the name and the color. */
  food: Food
}

type PotTrayProps = {
  /** In the order of the list. */
  foods: readonly PotTrayFood[]
  tappedId?: string
  onTap: (id: string) => void
}

/**
 * The pot seen from above, with one block per food. It is a picture: the list next to it has the same foods for
 * the keyboard and for screen readers.
 */
export function PotTray({ foods, tappedId, onTap }: PotTrayProps) {
  const places = layoutPot(foods.map(({ item }) => item.grams))
  const blocks = foods.flatMap((food, index) => {
    const place = places[index]
    return place ? [{ ...food, place }] : []
  })
  const isEmpty = blocks.length === 0
  const [hadBlocks, setHadBlocks] = useState(!isEmpty)
  if (!isEmpty && !hadBlocks) setHadBlocks(true)
  const bySize = blocks.toSorted((a, b) => b.item.grams - a.item.grams)
  return (
    <TrayFrame>
      {/* Each block has half of the 8px gap around it, and at the border that half falls outside. */}
      <div className="absolute -inset-1">
        {/* The order never follows the weight, or a food that gets heavier would be a new element. */}
        <AnimatePresence initial={false}>
          {blocks.map((block) => (
            // A small block goes above, because its tap area can be larger than it.
            <Place key={block.food.id} place={block.place} level={bySize.indexOf(block)}>
              <FoodBlock {...block} isTapped={block.food.id === tappedId} onTap={onTap} />
            </Place>
          ))}
        </AnimatePresence>
      </div>
      {isEmpty && (
        // After the last food, it waits for that block to leave, or it would cover it.
        <motion.div
          data-message
          initial={hadBlocks && { opacity: 0 }}
          animate={{ opacity: 1, transition: getMessageTransition() }}
        >
          <EmptyMessage />
        </motion.div>
      )}
    </TrayFrame>
  )
}

const getMessageTransition = () => ({
  ...getEnterTransition(),
  delay: getExitTransition().duration,
})

type PlaceProps = { place: Block; level: number; children: ReactNode }

/**
 * Moves with its block. It animates the place that `layoutPot` calculated, and not a scale, which would stretch the
 * text. A new change starts from what is on the screen.
 */
function Place({ place, level, children }: PlaceProps) {
  const isPresent = useIsPresent()
  const position = toPlace(place)
  const move = getMoveTransition()
  const appear = getLateEnterTransition()
  return (
    <motion.div
      // While it leaves it is only a picture.
      inert={!isPresent}
      className="absolute"
      // Motion does not animate `zIndex`, but it can wait before it changes a variable.
      style={{ zIndex: "var(--level)" }}
      // What enters or leaves stays below the others, or it would cover their texts while they still move.
      initial={{ ...position, opacity: 0, scale: 0.92, "--level": -1 }}
      animate={{ ...position, opacity: 1, scale: 1, "--level": level }}
      exit={{
        opacity: 0,
        scale: 0.92,
        "--level": -1,
        transition: { ...getExitTransition(), "--level": { duration: 0 } },
      }}
      transition={{
        ...move,
        opacity: appear,
        scale: appear,
        "--level": { delay: move.duration, duration: 0 },
      }}
    >
      {children}
    </motion.div>
  )
}

/** The tray while the pot is being read. It says that the pot is empty only without JavaScript. */
export const LoadingPotTray = () => (
  <TrayFrame>
    <div className="noscript:block hidden">
      <EmptyMessage />
    </div>
  </TrayFrame>
)

/** As tall as the space it gets. Its corners are the ones of the blocks plus the space around them. */
const TrayFrame = ({ children }: { children: ReactNode }) => (
  <div className="bg-surface shadow-pot flex flex-1 flex-col rounded-[calc(var(--radius-md)+0.625rem)] p-2.5 lg:rounded-xl lg:p-3.5">
    <div className="relative isolate min-h-62.5 flex-1 sm:min-h-80 lg:min-h-100">{children}</div>
  </div>
)

const EmptyMessage = () => (
  <p className="text-body text-ink-muted absolute inset-0 flex items-center justify-center px-4 text-center text-balance">
    {m.pot_empty()}
  </p>
)

type FoodBlockProps = PotTrayFood & { isTapped: boolean; onTap: (id: string) => void }

// At least as large as a finger, even when the block is not.
const TAP_AREA =
  "after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-1/2"

const FoodBlock = ({ item, food, isTapped, onTap }: FoodBlockProps) => (
  <div
    aria-hidden="true"
    data-block={food.id}
    onClick={() => onTap(food.id)}
    style={{ background: `var(--food-${food.swatch})`, color: `var(--food-${food.swatch}-on)` }}
    className={`absolute inset-1 cursor-pointer rounded-md [container-type:size] ${TAP_AREA} ${isTapped ? "outline-ink outline-2 outline-offset-3" : ""}`}
  >
    <Label item={item} name={food.name} />
  </div>
)

/** What fits in the block: nothing, the name, or also the numbers. The size of the block decides, in CSS. */
const Label = ({ item, name }: { item: PotFood; name: string }) => (
  <div
    data-label
    // The right side has less padding, so that more of the name and the calories fit on a phone.
    className="absolute inset-x-0 bottom-0 ps-1.5 pe-0.5 pb-1 @min-[4rem]:ps-2 @min-[4rem]:pe-1 @min-[8rem]:ps-2.5 @min-[8rem]:pe-1.5 [@container(height>=52px)]:pb-2.5 lg:[@container(width>=150px)_and_(height>=52px)]:pb-3.5 lg:@min-[9.375rem]:ps-3.5 lg:@min-[9.375rem]:pe-2.5 [@container(width<48px)_or_(height<28px)]:hidden"
  >
    <p className="text-support lg:@min-[9.375rem]:text-label truncate leading-[1.3] font-extrabold">
      {name}
    </p>
    <p className="text-micro [@container(height<42px)]:hidden">
      <FoodAmount item={item} />
    </p>
  </div>
)
