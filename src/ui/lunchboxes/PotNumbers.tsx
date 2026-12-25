import type { ReactNode } from "react"
import { getShownTotals } from "../../core/domain/lunchbox"
import type { Pot } from "../../core/domain/pot"
import { m } from "../../paraglide/messages.js"
import { formatTenth } from "../formatTenth"
import { formatWhole } from "../formatWhole"
import { MacroChip } from "../MacroChip"

const LOOKS = {
  dialog: {
    kcal: "text-[1.875rem] sm:text-[2.25rem]",
    rest: "text-support sm:text-body text-ink-brand",
    // On a phone, two and two.
    chips: "flex-col sm:flex-row",
  },
  card: {
    kcal: "text-2xl sm:text-[2rem]",
    rest: "text-micro sm:text-body text-ink-muted",
    chips: "",
  },
}

type PotNumbersProps = {
  /** Undefined while its foods are not here. */
  pot: Pot | undefined
  /** What takes the place of each number without a pot. */
  missing?: ReactNode
  look: keyof typeof LOOKS
}

/** The calories and the weight of a saved pot. */
export function PotCalories({ pot, missing, look }: PotNumbersProps) {
  const totals = pot && getShownTotals(pot)
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
      <span className={`text-ink leading-tight font-black tracking-[-0.02em] ${LOOKS[look].kcal}`}>
        {totals ? formatWhole(totals.kcal) : missing}
      </span>{" "}
      <span className={`leading-tight font-bold ${LOOKS[look].rest}`}>
        {m.unit_kcal()} · {totals ? formatWhole(totals.grams) : missing} {m.unit_grams()}
      </span>
    </p>
  )
}

/** The three macros and the fiber of a saved pot, each in a pill. What does not fit in a line goes down in pairs. */
export function PotMacros({ pot, missing, look }: PotNumbersProps) {
  const totals = pot && getShownTotals(pot)
  return (
    <div className={`flex flex-wrap gap-1.5 ${LOOKS[look].chips}`}>
      <div className="flex flex-wrap gap-1.5">
        <MacroChip macro="protein" look={look}>
          {totals ? formatWhole(totals.protein) : missing}
        </MacroChip>{" "}
        <MacroChip macro="carbs" look={look}>
          {totals ? formatWhole(totals.carbs) : missing}
        </MacroChip>
      </div>{" "}
      <div className="flex flex-wrap gap-1.5">
        <MacroChip macro="fat" look={look}>
          {totals ? formatTenth(totals.fat) : missing}
        </MacroChip>{" "}
        <MacroChip macro="fiber" look={look}>
          {totals ? formatTenth(totals.fiber) : missing}
        </MacroChip>
      </div>
    </div>
  )
}
