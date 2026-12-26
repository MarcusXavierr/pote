import { useState } from "react"
import type { Food } from "../../core/domain/food"
import { PORTIONS } from "../../core/domain/pot"
import type { PotComparison } from "../../core/domain/potGoals"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { formatWhole } from "../formatWhole"
import { Icon } from "../Icon"

type OilTipProps = {
  oil: PotComparison["oil"]
  onAdd: (oil: Food) => void
}

/**
 * Asks about the oil used in cooking, which people forget to count, and then says that it was counted. It is always on
 * the page, with its own space above, and opens and closes from wherever it is. Closed, nobody reaches it.
 */
export function OilTip({ oil, onAdd }: OilTipProps) {
  // The text stays while it closes.
  const [last, setLast] = useState(oil)
  if (oil && (oil.kind !== last?.kind || oil.grams !== last.grams)) setLast(oil)
  return (
    <div
      data-oil-tip
      inert={!oil}
      className={`grid transition-[grid-template-rows,opacity,visibility] duration-250 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${oil ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr] opacity-0"}`}
    >
      {/* It cuts what does not fit yet. The 4px around are for the focus ring of the button. */}
      <div className="-m-1 min-h-0 overflow-hidden p-1">
        {last && (
          <div className="grid pt-4 *:[grid-area:1/1] lg:pt-5">
            <Question
              grams={last.kind === "ask" ? last.grams : PORTIONS.fat}
              isHidden={last.kind !== "ask"}
              onAdd={() => oil?.kind === "ask" && onAdd(oil.food)}
            />
            {last.kind === "counted" && <Counted grams={last.grams} />}
          </div>
        )}
      </div>
    </div>
  )
}

type QuestionProps = {
  grams: number
  /** It still gives its size to what takes its place, so that nothing around moves. */
  isHidden: boolean
  onAdd: () => void
}

/** One row at any width: on a narrow phone the question takes more lines, and the button stays beside it. */
const Question = ({ grams, isHidden, onAdd }: QuestionProps) => (
  <div
    className={`bg-brand-tint flex items-center gap-x-2.5 rounded-md p-3 lg:gap-x-4 lg:ps-4 ${isHidden ? "invisible" : ""}`}
  >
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
      onClick={onAdd}
    >
      {m.pot_oil_add({ grams: formatWhole(grams) })}
    </Button>
  </div>
)

/** Without a button: the list and "Desfazer" take the oil out. */
const Counted = ({ grams }: { grams: number }) => (
  <p className="text-brand-strong text-support inset-ring-brand flex items-center gap-2 rounded-md px-3 leading-5 font-bold inset-ring-[1.5px] transition-opacity duration-200 motion-reduce:transition-none lg:gap-3 lg:px-4 starting:opacity-0">
    <Icon name="check" size={20} className="flex-none" />
    <span className="text-pretty">{m.pot_oil_counted({ grams: formatWhole(grams) })}</span>
  </p>
)
