import { type ComponentProps, type ReactNode, useId, useImperativeHandle, useRef } from "react"
import { m } from "../paraglide/messages.js"
import { Icon } from "./Icon"

// `input:read-only` and not `:read-only`, which also matches the unit's span.
const BOX =
  "min-h-12 items-center rounded-md border-2 border-line bg-surface focus-within:border-brand focus-within:ring-4 focus-within:ring-brand-ring has-aria-invalid:border-error has-aria-invalid:focus-within:ring-error-tint has-[input:read-only]:bg-transparent has-[input:read-only]:not-focus-within:border-transparent"

const HERO = {
  // The spacing between the digits is negative and an input cuts what is outside its text, so the last digit needs
  // room. Only up to four digits, or a long text would not shrink to fit the screen.
  getMinWidth: (text: string) => `max(5rem, ${Math.min(text.length, 4)}ch)`,
  inputMode: "decimal",
  label: "text-ink-muted",
  frame: "max-w-full items-baseline self-start",
  input:
    "box-content border-b-4 border-brand-ring pb-1 leading-none font-black tracking-[-0.03em] tabular-nums field-sizing-content transition-colors hover:border-brand focus:border-brand aria-invalid:border-error",
  unit: "ms-2 text-[1.375rem] font-extrabold",
  // Two lines on the narrowest phones, where the hint wraps. If a shorter error moved the save button
  // up while it is being pressed, the click would be lost.
  note: "max-[22.5rem]:min-h-[2lh]",
} as const

// In a box, the input fills the height and the padding, so a tap there focuses it.
const LOOKS = {
  text: {
    getMinWidth: undefined,
    inputMode: undefined,
    label: "text-ink",
    frame: BOX,
    input: "min-w-0 flex-1 self-stretch px-4 text-item",
    unit: "",
    note: "",
  },
  box: {
    getMinWidth: undefined,
    inputMode: "decimal",
    label: "text-ink",
    frame: `max-w-full self-start ${BOX}`,
    input: "min-w-11 self-stretch ps-4 text-end text-number-chip tabular-nums field-sizing-content",
    unit: "ms-1.5 me-4 text-support font-bold",
    note: "",
  },
  hero: { ...HERO, input: `pe-4 max-[22.5rem]:pe-0 text-[4rem] ${HERO.input}` },
  heroOnBuilder: { ...HERO, input: `text-[4rem] lg:text-kcal-hero ${HERO.input}` },
} as const

// The label and the note on the left, the box on the right. The height fits a note of two lines.
const ROW = "grid min-h-14 content-center gap-x-3"

// If the page moved when an error appears, a click on a button below would be lost. So with an error the
// left column is never narrower than half of it: on a phone it takes two lines, however long the number is.
const COLUMNS =
  "grid-cols-[minmax(0,1fr)_fit-content(60%)] has-aria-invalid:grid-cols-[minmax(6.75rem,1fr)_fit-content(60%)]"

const LAYOUTS = {
  stack: { root: "flex flex-col", label: "text-label mb-2", frame: "", input: "", note: "mt-1.5" },
  row: {
    root: `${ROW} ${COLUMNS}`,
    label: "text-label self-end",
    frame: "col-start-2 row-span-2 row-start-1 my-auto min-w-0 justify-self-end",
    input: "",
    note: "self-start",
  },
  // A row for a help of several lines. They break in the same place with and without an error, and on the
  // narrowest phones a number of more than two digits scrolls inside its box.
  rowWithLongHelp: {
    root: `${ROW} grid-cols-[minmax(6.75rem,1fr)_fit-content(60%)]`,
    label: "text-label self-end",
    frame: "col-start-2 row-span-2 row-start-1 my-auto min-w-0 justify-self-end",
    input: "",
    note: "self-start",
  },
  // A row, and from `lg` a column with a box as wide as the field.
  block: {
    root: `${ROW} ${COLUMNS} lg:flex lg:flex-col`,
    label: "text-label self-end lg:mb-2 lg:self-start",
    frame: "col-start-2 row-span-2 row-start-1 my-auto min-w-0 justify-self-end lg:my-0 lg:w-full",
    input: "lg:flex-1",
    note: "self-start lg:mt-2 lg:self-stretch",
  },
}

type FieldProps = {
  /** A node when the text changes with the size of the screen. Only the visible part is read out. */
  label: ReactNode
  value: string
  onChange: (value: string) => void
  help?: ReactNode
  /** Shown when set. The screen decides when: after the person leaves the field or tries to save. */
  error?: string
  /** Makes it a number with this unit after it ("kcal"). Read what was typed with `parseNumber`. */
  unit?: ReactNode
  /**
   * "hero" is the one big number of a screen, and needs a `unit`. "heroOnBuilder" is the same, and larger
   * on a computer.
   */
  look?: "box" | "hero" | "heroOnBuilder"
  /**
   * "row" puts the box on the right of the label, for a list of fields. "rowWithLongHelp" is for a help
   * that wraps on a phone. "block" is a row only below `lg`, and from there puts the label, a
   * full-width box and the note in a column.
   */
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
  const describedBy = [unit && unitId, (error || help) && noteId].filter(Boolean).join(" ")

  return (
    <div className={`group/field ${place.root} ${className}`}>
      <label htmlFor={id} className={`${styles.label} ${place.label}`}>
        {label}
      </label>
      <div className={`flex transition-colors ${styles.frame} ${place.frame}`}>
        <input
          // Never type="number": some browsers reject the decimal comma there.
          inputMode={styles.inputMode}
          {...rest}
          id={id}
          // Firefox has no field-sizing, and there this keeps the frame near the number.
          size={Math.max(value.length, 1)}
          style={{ minWidth: styles.getMinWidth?.(value) }}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className={`text-ink placeholder:text-ink-muted bg-transparent outline-none focus-visible:outline-none ${styles.input} ${place.input}`}
        />
        {unit && (
          <span id={unitId} className={`text-ink-muted ${styles.unit}`}>
            {unit}
          </span>
        )}
      </div>
      <Note id={noteId} help={help} error={error} className={`${place.note} ${styles.note}`} />
    </div>
  )
}

type NoteProps = Pick<FieldProps, "help" | "error"> & {
  id: string
  className: string
}

/**
 * The help or, in its place, the error. A text of help stays in the same cell, in a hidden
 * pseudo-element, so an error with fewer lines does not make the note shorter.
 */
function Note({ id, help, error, className }: NoteProps) {
  const note = error || help
  if (!note) return null
  return (
    <p
      data-help={typeof help === "string" ? help : undefined}
      className={`text-micro text-ink-muted group-has-aria-invalid/field:text-error-ink grid font-semibold *:[grid-area:1/1] before:invisible before:content-[attr(data-help)] before:[grid-area:1/1] ${className}`}
    >
      {/* The id is not on the cell, whose hidden text could enter the description of the field. */}
      <span id={id}>{note}</span>
    </p>
  )
}

type SearchFieldProps = {
  /** Read out as the field's name and shown while it is empty. */
  label: string
  value: string
  onChange: (value: string) => void
} & Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "placeholder" | "aria-label">

export function SearchField({
  label,
  value,
  onChange,
  className = "",
  ref,
  ...rest
}: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  // The screen may need the input too.
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(ref, () => input.current)

  function clear() {
    onChange("")
    // The button goes away with the text.
    input.current?.focus()
  }

  return (
    <div
      className={`border-brand-ring bg-surface focus-within:border-brand focus-within:shadow-search group/search flex min-h-13 items-center gap-3.5 rounded-full border-2 px-[18px] transition-[border-color,box-shadow] ${className}`}
    >
      <Icon
        name="search"
        className="text-brand-strong group-focus-within/search:text-brand flex-none transition-colors"
      />
      <input
        {...rest}
        ref={input}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="text-item text-ink placeholder:text-ink-muted min-w-0 flex-1 self-stretch bg-transparent font-bold outline-none placeholder:font-semibold focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label={m.search_clear()}
          onClick={clear}
          className="text-ink-muted hover:text-ink -me-3 inline-flex size-11 flex-none items-center justify-center rounded-full transition-colors focus-visible:-outline-offset-2"
        >
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}
