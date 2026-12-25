import type { ReactNode } from "react"
import { m } from "../paraglide/messages.js"
import { getMacroTexts } from "./MacroAmount"

const COLORS = {
  protein: "bg-macro-protein-tint text-macro-protein-ink",
  carbs: "bg-macro-carb-tint text-macro-carb-ink",
  fat: "bg-macro-fat-tint text-macro-fat-ink",
  fiber: "bg-macro-fiber-tint text-macro-fiber-ink",
}

const LOOKS = {
  // The four of them fit in one line of a card, from a phone of 360px.
  card: "min-h-6.5 px-2 text-micro xl:px-2.5",
  // Larger on a computer.
  dialog: "min-h-6.5 px-2 text-micro sm:min-h-7.5 sm:px-2.5 sm:text-support",
}

type MacroChipProps = {
  macro: keyof typeof COLORS
  look: keyof typeof LOOKS
  /** The grams, already written. */
  children: ReactNode
}

/** A macro of a whole pot, in a pill of its color. Screen readers hear the whole word. */
export function MacroChip({ macro, look, children }: MacroChipProps) {
  const { letter, name } = getMacroTexts()[macro]
  // The dialog has it on a green box, where the tint of the fiber disappears.
  const colors =
    macro === "fiber" && look === "dialog" ? "bg-surface text-macro-fiber-ink" : COLORS[macro]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-extrabold whitespace-nowrap tabular-nums ${colors} ${LOOKS[look]}`}
    >
      <span aria-hidden="true">{letter}</span>
      <span>
        <span className="sr-only">{name} </span>
        {children} {m.unit_grams()}
      </span>
    </span>
  )
}
