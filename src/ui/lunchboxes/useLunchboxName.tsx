import { useRef, useState } from "react"
import { cleanName, MAX_NAME_LENGTH } from "../../core/domain/lunchbox"
import { m } from "../../paraglide/messages.js"
import { Field } from "../Field"

/** The field with the name of a lunchbox and its rules, for every dialog that asks for it. */
export function useLunchboxName(initial = "") {
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(initial)
  const [showsMissing, setShowsMissing] = useState(false)

  return {
    input,
    field: (
      <Field
        ref={input}
        label={m.lunchbox_name()}
        value={name}
        onChange={(typed) => {
          setName(typed)
          setShowsMissing(false)
        }}
        help={m.lunchbox_name_hint()}
        error={showsMissing ? m.lunchbox_name_missing() : undefined}
        maxLength={MAX_NAME_LENGTH}
        autoComplete="off"
      />
    ),
    /** The name to save. Without one, it gives undefined and the field asks for it. */
    getName: () => {
      const cleaned = cleanName(name)
      if (!cleaned) {
        setShowsMissing(true)
        input.current?.focus()
      }
      return cleaned
    },
  }
}
