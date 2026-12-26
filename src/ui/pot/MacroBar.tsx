import type { Grams } from "../../core/domain/goals"
import { MARKER_PLACE } from "../../core/domain/potGoals"

const COLORS = {
  protein: { fill: "bg-macro-protein", rest: "lg:bg-macro-protein-tint" },
  carbs: { fill: "bg-macro-carb", rest: "lg:bg-macro-carb-tint" },
  fat: { fill: "bg-macro-fat", rest: "lg:bg-macro-fat-tint" },
  fiber: { fill: "bg-macro-fiber", rest: "lg:bg-macro-fiber-tint" },
}

type MacroBarProps = {
  macro: keyof Grams
  /** From 0 to 1. */
  filled: number
  /** Its place on the screen. */
  className?: string
}

/** How much of a nutrient there is, next to the suggestion. Decorative: the text next to it says the same. */
export function MacroBar({ macro, filled, className = "" }: MacroBarProps) {
  const { fill, rest } = COLORS[macro]
  return (
    <div aria-hidden="true" data-bar={macro} className={`relative h-2 lg:h-3.5 ${className}`}>
      <div className={`bg-surface h-full rounded-full ${rest}`}>
        {/* The least it shows is this circle: 1 g of fat would be as thin as a second marker. */}
        <div
          data-start
          className={`absolute aspect-square h-full rounded-full transition-opacity duration-250 motion-reduce:transition-none ${fill} ${filled === 0 ? "opacity-0" : ""}`}
        />
        {/* As wide as the bar and cut, so that both ends are round at any value and nothing changes size. */}
        <div
          data-fill
          className={`relative h-full transition-[clip-path] duration-250 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${fill}`}
          style={{ clipPath: `inset(0 ${(1 - filled) * 100}% 0 0 round 99px)` }}
        />
      </div>
      <div
        data-marker
        className="bg-macro-marker absolute -inset-y-[3px] w-[3px] -translate-x-1/2 rounded-full lg:-inset-y-1"
        style={{ left: `${MARKER_PLACE * 100}%` }}
      />
    </div>
  )
}
