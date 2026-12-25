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
  onAdd: (oil: Food) => void
}

/**
 * Asks about the oil used in cooking, which people forget to count. It is always on the page, with its own space above,
 * and opens and closes from wherever it is. Closed, nobody reaches it.
 */
export function OilTip({ oil, onAdd }: OilTipProps) {
  // The text stays while it closes.
  const [grams, setGrams] = useState(oil?.grams)
  if (oil && oil.grams !== grams) setGrams(oil.grams)
  return (
    <div
      data-oil-tip
      inert={!oil}
      className={`grid transition-[grid-template-rows,opacity,visibility] duration-250 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${oil ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr] opacity-0"}`}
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
