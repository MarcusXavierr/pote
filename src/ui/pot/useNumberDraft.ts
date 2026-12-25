import { type FocusEvent, type KeyboardEvent, useState } from "react"
import { parseNumber } from "../../core/domain/numbers"
import { getLocale } from "../../paraglide/runtime.js"
import { formatWhole } from "../formatWhole"

type NumberDraftOptions = {
  value: number
  /** Gets a whole number, 0 or more. Every one is valid when left out. */
  isValid?: (typed: number) => boolean
  onCommit: (typed: number) => void
}

/**
 * The props of an input for a whole number that applies on leaving it or on Enter, and not at each digit. Esc, an
 * empty text and an invalid number bring the old number back.
 */
export function useNumberDraft({ value, isValid = () => true, onCommit }: NumberDraftOptions) {
  // Null while nobody types, so that it shows the number of now.
  const [text, setText] = useState<string | null>(null)

  function commit() {
    if (text === null) return
    setText(null)
    const typed = parseNumber(text, getLocale())
    if (typed === undefined || typed < 0) return
    // `abs` only turns -0 into 0.
    const whole = Math.round(Math.abs(typed))
    if (isValid(whole)) onCommit(whole)
  }

  return {
    value: text ?? formatWhole(value),
    onChange: setText,
    onFocus: (event: FocusEvent<HTMLInputElement>) => event.currentTarget.select(),
    onBlur: commit,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter") commit()
      if (event.key === "Escape") setText(null)
    },
  }
}
