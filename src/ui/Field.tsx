import { type ComponentProps, type ReactNode, useId } from "react"
import { Icon } from "./Icon"

// `input:read-only` and not `:read-only`, which also matches the unit's span.
const BOX =
  "min-h-12 items-center rounded-md border-2 border-line bg-surface focus-within:border-brand focus-within:ring-4 focus-within:ring-brand-ring has-aria-invalid:border-error has-aria-invalid:focus-within:ring-error-tint has-[input:read-only]:bg-transparent has-[input:read-only]:not-focus-within:border-transparent"

// In a box, the input fills the height and the padding, so a tap there focuses it.
const LOOKS = {
  text: {
    inputMode: undefined,
    label: "text-ink",
    frame: BOX,
    input: "min-w-0 flex-1 self-stretch px-4 text-item",
    unit: "",
    note: "",
  },
  box: {
    inputMode: "decimal",
    label: "text-ink",
    frame: `max-w-full self-start ${BOX}`,
    input: "min-w-11 self-stretch ps-4 text-end text-number-chip tabular-nums field-sizing-content",
    unit: "ms-1.5 me-4 text-support font-bold",
    note: "",
  },
  hero: {
    inputMode: "decimal",
    label: "text-ink-muted",
    frame: "max-w-full items-baseline self-start",
    input:
      "min-w-20 border-b-4 border-brand-ring pe-4 max-[22.5rem]:pe-0 pb-1 text-[4rem] leading-none font-black tracking-[-0.03em] tabular-nums field-sizing-content transition-colors focus:border-brand aria-invalid:border-error",
    unit: "ms-2 text-[1.375rem] font-extrabold",
    // Two lines on the narrowest phones, where the hint wraps. If a shorter error moved the save button
    // up while it is being pressed, the click would be lost.
    note: "max-[22.5rem]:min-h-[2lh]",
  },
} as const

const LAYOUTS = {
  stack: { root: "flex flex-col", label: "text-label mb-2", frame: "", note: "mt-1.5" },
  // The label and the note on the left, the box on the right. The height fits a note of two lines, so
  // a long error on a phone moves nothing below it.
  row: {
    root: "grid min-h-14 grid-cols-[minmax(0,1fr)_fit-content(60%)] content-center gap-x-3",
    label: "text-label self-end",
    frame: "col-start-2 row-span-2 row-start-1 my-auto min-w-0 justify-self-end",
    note: "self-start",
  },
}

type FieldProps = {
  /** A node when the text changes with the size of the screen. Only the visible part is read out. */
  label: ReactNode
  value: string
  onChange: (value: string) => void
  help?: string
  /** Shown when set. The screen decides when: after the person leaves the field or tries to save. */
  error?: string
  /** Makes it a number with this unit after it ("kcal"). Read what was typed with `parseNumber`. */
  unit?: string
  /** "hero" is the one big number of a screen, and needs a `unit`. */
  look?: "box" | "hero"
  /** "row" puts the box on the right of the label, for a list of fields. */
  layout?: keyof typeof LAYOUTS
  className?: string
} & Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "className" | "id" | "type" | "size" | "aria-invalid" | "aria-describedby"
>

export function Field({
  label,
  value,
  onChange,
  help,
  error,
  unit,
  look = "box",
  layout = "stack",
  className = "",
  ...rest
}: FieldProps) {
  const id = useId()
  const unitId = useId()
  const noteId = useId()
  const styles = LOOKS[unit ? look : "text"]
  const place = LAYOUTS[layout]
  const note = error || help
  const describedBy = [unit && unitId, note && noteId].filter(Boolean).join(" ")

  return (
    <div className={`group/field ${place.root} ${className}`}>
      <label htmlFor={id} className={`${styles.label} ${place.label}`}>
        {label}
      </label>
      <div className={`flex transition-colors ${styles.frame} ${place.frame}`}>
        <input
          // Never type="number": it rejects "2.100".
          inputMode={styles.inputMode}
          {...rest}
          id={id}
          // Firefox has no field-sizing, and there this keeps the frame near the number.
          size={Math.max(value.length, 1)}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className={`text-ink placeholder:text-ink-muted bg-transparent outline-none focus-visible:outline-none ${styles.input}`}
        />
        {unit && (
          <span id={unitId} className={`text-ink-muted ${styles.unit}`}>
            {unit}
          </span>
        )}
      </div>
      {note && (
        <p
          id={noteId}
          className={`text-micro text-ink-muted group-has-aria-invalid/field:text-error-ink font-semibold ${place.note} ${styles.note}`}
        >
          {note}
        </p>
      )}
    </div>
  )
}

type SearchFieldProps = {
  /** Read out as the field's name and shown while it is empty. */
  label: string
  value: string
  onChange: (value: string) => void
} & Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "placeholder" | "aria-label">

export function SearchField({ label, value, onChange, className = "", ...rest }: SearchFieldProps) {
  return (
    <div
      className={`border-brand-ring bg-surface focus-within:border-brand focus-within:ring-brand-ring flex min-h-13 items-center gap-2 rounded-full border-2 px-[18px] transition-colors focus-within:ring-4 ${className}`}
    >
      <Icon name="search" className="text-brand-strong flex-none" />
      <input
        {...rest}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="text-item text-ink placeholder:text-ink-muted min-w-0 flex-1 self-stretch bg-transparent outline-none focus-visible:outline-none"
      />
    </div>
  )
}
