import { m } from "../paraglide/messages.js"
import { formatTenth } from "./formatTenth"

type MacroAmountProps = {
  macro: keyof typeof DOTS
  /** Null when nobody measured it, which is not zero. */
  grams: number | null
}

const DOTS = {
  protein: "bg-macro-protein",
  carbs: "bg-macro-carb",
  fat: "bg-macro-fat",
  fiber: "bg-macro-fiber",
}

/** A macro in a line of a food: its dot, its letter and the grams. Screen readers hear the whole word. */
export function MacroAmount({ macro, grams }: MacroAmountProps) {
  const { letter, name } = getMacroTexts()[macro]
  return (
    <span
      data-macro={macro}
      className="text-micro text-ink-muted inline-flex items-center gap-1 font-semibold whitespace-nowrap tabular-nums"
    >
      <span aria-hidden="true" className={`size-2 flex-none rounded-full ${DOTS[macro]}`} />
      <span aria-hidden="true" className="text-ink font-extrabold">
        {letter}
      </span>
      <span>
        <span className="sr-only">{name} </span>
        {grams === null ? m.foods_no_data() : `${formatTenth(grams)} ${m.unit_grams()}`}
      </span>
    </span>
  )
}

/** The letter of each macro, and the word that screen readers hear in its place. */
export const getMacroTexts = () => ({
  protein: { letter: m.macro_protein_letter(), name: m.macro_protein() },
  carbs: { letter: m.macro_carbs_letter(), name: m.macro_carbs() },
  fat: { letter: m.macro_fat_letter(), name: m.macro_fat() },
  fiber: { letter: m.macro_fiber_letter(), name: m.foods_fiber() },
})
