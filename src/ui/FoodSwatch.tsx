// On a white card, these need an edge to be seen.
const PALE = new Set(["rice", "dairy"])

type FoodSwatchProps = {
  /** The food's `swatch`. */
  swatch: string
  className: string
}

/** The color of a food. Decorative: the name is always next to it. `className` gives it the size. */
export const FoodSwatch = ({ swatch, className }: FoodSwatchProps) => (
  <span
    aria-hidden="true"
    data-swatch
    style={{ background: `var(--food-${swatch})` }}
    className={`rounded-[min(var(--radius-sm),33%)] ${PALE.has(swatch) ? "inset-ring inset-ring-ink/15" : ""} ${className}`}
  />
)
