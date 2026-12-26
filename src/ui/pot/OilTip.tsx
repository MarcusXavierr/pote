import { useState } from "react"
import type { Food } from "../../core/domain/food"
import type { PotComparison } from "../../core/domain/potGoals"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { formatWhole } from "../formatWhole"
import { Icon } from "../Icon"

type OilTipProps = {
  /** Undefined when there is nothing to ask. */
  oil: PotComparison["oil"]
  /** The card comes in place of the loading one, which has the tip closed. */
  isAfterReading: boolean
  onAdd: (oil: Food) => void
}

/**
 * From `lg` the rows above take the space that is free. Closed, the tip keeps half of its own, so they move half as much
 * when it opens. It also opens after the pot is read, because nobody knows about it before.
 */
const CLOSED = "grid-rows-[0fr] lg:pb-10"
const OPEN = "grid-rows-[1fr]"
const FROM_CLOSED = "lg:starting:grid-rows-[0fr] lg:starting:pb-10"

/** Its place while the pot is being read. */
export const LoadingOilTip = () => <div className={`grid ${CLOSED}`} />

/**
 * Asks about the oil used in cooking, which people forget to count. It is always on the page, with its own space above,
 * and opens and closes from wherever it is. Closed, nobody reaches it.
 */
export function OilTip({ oil, isAfterReading, onAdd }: OilTipProps) {
  // The text stays while it closes.
  const [grams, setGrams] = useState(oil?.grams)
  if (oil && oil.grams !== grams) setGrams(oil.grams)
  return (
    <div
      data-oil-tip
      inert={!oil}
      className={`grid transition-[grid-template-rows,padding-bottom,opacity,visibility] duration-250 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${oil ? OPEN : `invisible opacity-0 ${CLOSED}`} ${isAfterReading ? FROM_CLOSED : ""}`}
    >
      {/* It cuts what does not fit yet. The 4px around are for the focus ring of the button. */}
      <div className="-m-1 min-h-0 overflow-hidden p-1">
        {grams !== undefined && (
          <div className="pt-4 lg:pt-5">
            {/* One row at any width: on a narrow phone the question takes more lines, and the button stays beside it. */}
            <div className="bg-brand-tint flex items-center gap-x-2.5 rounded-md p-3 lg:gap-x-4 lg:ps-4">
              <p className="text-brand-strong text-support flex min-w-0 flex-1 items-center gap-2 leading-5 font-bold lg:gap-3">
                <Icon name="star" size={20} className="flex-none" />
                <span>{m.pot_oil_question()}</span>
              </p>
              <Button
                variant="outline"
                size="small"
                icon="plus"
                className="flex-none"
                aria-label={m.pot_oil_add_spoken({ grams: formatWhole(grams) })}
                onClick={() => oil && onAdd(oil.food)}
              >
                {m.pot_oil_add({ grams: formatWhole(grams) })}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
