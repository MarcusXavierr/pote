import { layoutPot } from "../../core/domain/potLayout"
import { toPlace } from "./toPlace"

type PotMiniatureProps = {
  /** A food at 0 g is not drawn. */
  foods: readonly { id: string; swatch: string; grams: number }[]
  /** Its size: the drawing fills it. */
  className: string
}

/** The small drawing of a pot, for a saved lunchbox. Decorative: its foods are written next to it. */
export function PotMiniature({ foods, className }: PotMiniatureProps) {
  const places = layoutPot(foods.map(({ grams }) => grams))
  return (
    <div
      aria-hidden="true"
      className={`bg-surface ring-brand-ring rounded-md p-1.5 ring-4 ${className}`}
    >
      <div className="relative size-full">
        {/* Each block has half of the 4px gap around it, and at the border that half falls outside. */}
        <div className="absolute -inset-0.5">
          {foods.map(({ id, swatch }, index) => {
            const place = places[index]
            return (
              place && (
                <div key={id} className="absolute p-0.5" style={toPlace(place)}>
                  {/* The corners of the tokens are for larger things: here they would make every block a pill. */}
                  <div
                    className="size-full rounded-[0.5rem]"
                    style={{ background: `var(--food-${swatch})` }}
                  />
                </div>
              )
            )
          })}
        </div>
      </div>
    </div>
  )
}
