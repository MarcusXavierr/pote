import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { Food } from "../../core/domain/food"
import type { Pot } from "../../core/domain/pot"
import { m } from "../../paraglide/messages.js"
import { Placeholder } from "../Placeholder"
import { PotMiniature } from "../pot/PotMiniature"
import { getMealName } from "./getMealName"
import { getNamedFoods } from "./getNamedFoods"
import { PotCalories, PotMacros } from "./PotNumbers"
import type { OpenLunchbox } from "./useLunchboxes"

type LunchboxCardProps = OpenLunchbox & {
  foods: ReadonlyMap<string, Food>
  /** Without the foods there are no numbers, and none are coming. */
  foodsFailed: boolean
  /** It was just saved. */
  isNew: boolean
}

/** A saved lunchbox: its drawing, its meal, its name and its numbers. */
export function LunchboxCard({ lunchbox, pot, foods, foodsFailed, isNew }: LunchboxCardProps) {
  const card = useRef<HTMLElement>(null)

  // The button that saved it went away with its page.
  useEffect(() => {
    if (isNew) card.current?.focus({ preventScroll: true })
  }, [isNew])

  return (
    <CardFrame
      cardRef={card}
      titleId={`lunchbox-${lunchbox.id}`}
      isNew={isNew}
      pot={pot}
      foods={foods}
      missing={foodsFailed ? "–" : NUMBER_COMING}
      pills={
        <>
          <span className={`bg-surface-sunken text-ink-brand ${PILL}`}>
            {/* "Qualquer uma" needs the question of the dialog to be understood. */}
            {lunchbox.meal === "any" ? m.lunchbox_both_meals() : getMealName(lunchbox.meal)}
          </span>
          {isNew && (
            <span className={`bg-brand-strong text-surface ${PILL}`}>{m.lunchbox_new()}</span>
          )}
        </>
      }
    >
      <LunchboxName id={`lunchbox-${lunchbox.id}`}>{lunchbox.name}</LunchboxName>
    </CardFrame>
  )
}

/** Up to two lines. When that cuts it, a tap on the name shows the rest, and another cuts it again. */
function LunchboxName({ id, children }: { id: string; children: string }) {
  const name = useRef<HTMLHeadingElement>(null)
  const [isCut, setIsCut] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useLayoutEffect(() => {
    const heading = name.current
    // Open, it is never cut, and the button must stay to cut it again.
    if (!heading || isOpen) return
    // The letters are a little taller than their line, so only the height of a line means a cut.
    const measure = () => setIsCut(heading.scrollHeight - heading.clientHeight > 10)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(heading)
    // The font can arrive after the names, and it changes where the lines break but not the size of the heading.
    document.fonts.addEventListener("loadingdone", measure)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener("loadingdone", measure)
    }
  }, [isOpen])

  return (
    <div className="relative">
      <h2 ref={name} id={id} className={`${NAME} ${isOpen ? "" : "line-clamp-2"}`}>
        {children}
      </h2>
      {isCut && (
        <button
          type="button"
          aria-label={m.lunchbox_whole_name()}
          aria-expanded={isOpen}
          aria-describedby={id}
          onClick={() => setIsOpen(!isOpen)}
          className="absolute -inset-x-1.5 inset-y-0 cursor-pointer rounded-sm"
        />
      )}
    </div>
  )
}

/** The place of a card while the lunchboxes are being read. */
export const LoadingLunchboxCard = () => (
  <CardFrame
    pot={undefined}
    foods={new Map()}
    missing={NUMBER_COMING}
    pills={<Placeholder className="h-6 w-16" />}
  >
    <p className={NAME}>
      <Placeholder className="h-[0.8em] w-3/4" />
    </p>
  </CardFrame>
)

/** For the cards and what holds them: one row each for the drawing, the name, the calories and the macros. */
export const CARD_ROWS = "sm:row-span-4 sm:grid sm:grid-rows-subgrid"

const NAME = "text-item sm:text-section w-full font-black text-pretty wrap-anywhere"
const PILL =
  "text-micro inline-flex min-h-6 items-center rounded-full px-2.5 max-[22.5rem]:px-2 font-extrabold"
const NUMBER_COMING = <Placeholder className="h-[0.7em] w-[1.8em]" />

type CardFrameProps = {
  cardRef?: Ref<HTMLElement>
  /** Undefined for a card that is only a place. */
  titleId?: string
  isNew?: boolean
  pot: Pot | undefined
  foods: ReadonlyMap<string, Food>
  missing: ReactNode
  pills: ReactNode
  /** The name. */
  children: ReactNode
}

/**
 * On a phone the drawing goes at the left, and the macros in a line of their own. On a computer the cards of a line
 * share its rows, so that their numbers are at the same height whatever the size of the names.
 */
const CardFrame = ({
  cardRef,
  titleId,
  isNew = false,
  pot,
  foods,
  missing,
  pills,
  children,
}: CardFrameProps) => (
  <article
    ref={cardRef}
    tabIndex={-1}
    aria-hidden={!titleId}
    aria-labelledby={titleId}
    // The green line already shows the new one, which takes the focus.
    className={`bg-surface shadow-card grid h-full grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 max-[22.5rem]:gap-x-3 gap-y-0 rounded-lg p-3.5 focus-visible:outline-none sm:grid-cols-1 sm:rounded-xl sm:p-4.5 ${CARD_ROWS} ${isNew ? "ring-brand ring-2" : ""}`}
  >
    <PotMiniature
      foods={pot ? getNamedFoods(pot, foods) : []}
      // Narrower on the narrowest phones, so that the longest meal and "Nova" share a line.
      className="row-span-2 h-21 w-23 max-[22.5rem]:w-18 sm:row-span-1 sm:h-31.5 sm:w-full"
    />
    <div className="sm:mt-4">
      <div className="mb-1.5 flex flex-wrap gap-1.5">{pills}</div>
      {children}
    </div>
    <div className="mt-1.5">
      <PotCalories pot={pot} missing={missing} look="card" />
    </div>
    <div className="col-span-full mt-4 sm:mt-3">
      <PotMacros pot={pot} missing={missing} look="card" />
    </div>
  </article>
)
