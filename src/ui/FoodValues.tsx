import type { Food } from "../core/domain/food"
import { m } from "../paraglide/messages.js"
import { formatWhole } from "./formatWhole"
import { MacroAmount } from "./MacroAmount"

type Macro = "protein" | "carbs" | "fat" | "fiber"

type FoodValuesProps = {
  /** For 100 g or for what is in the pot: the screen decides. */
  values: Food["per100g"]
  /** Three or four, two by two. */
  macros: readonly (readonly [Macro, Macro?])[]
}

/**
 * The calories and the macros of a food. The width decides the layout, and not the length of the numbers, so that
 * the lines of a list look the same: everything in one line, or the calories above the macros, or two columns. When
 * a long number does not fit, the space between the macros shrinks, and then they break two by two.
 */
export function FoodValues({ values, macros }: FoodValuesProps) {
  const columns = macros.at(-1)?.length === 2 ? FOUR_MACROS : THREE_MACROS
  return (
    <span className="@container/values block">
      <span
        className={`text-micro text-ink-muted flex flex-wrap gap-x-2.5 font-semibold tabular-nums ${columns.root}`}
      >
        <span className={`@max-xs/values:basis-full ${columns.kcal}`}>
          {m.kcal_amount({ kcal: formatWhole(values.kcal) })}
        </span>{" "}
        <span
          className={`flex grow @max-xs/values:flex-wrap @xs/values:basis-[min-content] ${columns.contents}`}
        >
          {macros.map(([first, second], index) => (
            <span key={first} className={`contents ${columns.contents}`}>
              {index > 0 && <span className={`max-w-3 grow basis-1.5 ${columns.space}`} />}
              <span className={`flex max-w-max grow basis-[min-content] ${columns.contents}`}>
                <MacroAmount macro={first} grams={values[first]} />
                {second && (
                  <>
                    <Space className={columns.space} />
                    <MacroAmount macro={second} grams={values[second]} />
                  </>
                )}
              </span>
            </span>
          ))}
        </span>
      </span>
    </span>
  )
}

// Two columns where the longest values would not fit in one line. Three macros share them with the calories.
const THREE_MACROS = {
  root: "@max-[13.6rem]/values:grid @max-[13.6rem]/values:grid-cols-[4.75rem_1fr] @max-[13.6rem]/values:gap-x-0",
  kcal: "",
  contents: "@max-[13.6rem]/values:contents",
  space: "@max-[13.6rem]/values:hidden",
}
const FOUR_MACROS = {
  root: "@max-[15.5rem]/values:grid @max-[15.5rem]/values:grid-cols-[5rem_1fr] @max-[15.5rem]/values:gap-x-0",
  kcal: "@max-[15.5rem]/values:col-span-2",
  contents: "@max-[15.5rem]/values:contents",
  space: "@max-[15.5rem]/values:hidden",
}

/** Between 6 and 12px. The two parts can break, so the smallest width of the pair counts only one. */
const Space = ({ className }: { className: string }) => (
  <span className={`flex h-0 grow flex-wrap ${className}`}>
    <span className="w-1.5" />
    <span className="w-1.5" />
  </span>
)
