import { useEffect, useLayoutEffect, useRef } from "react"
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
 *
 * Four macros need a container called `pot` around the list. On a phone each food decides by itself: see `useFit`.
 */
export function FoodValues({ values, macros }: FoodValuesProps) {
  const hasFour = macros.at(-1)?.length === 2
  const columns = hasFour ? FOUR_MACROS : THREE_MACROS
  const line = useFit(hasFour)
  return (
    <span className="@container/values block">
      <span
        className={`text-micro text-ink-muted flex flex-wrap gap-x-2.5 font-semibold tabular-nums ${columns.root}`}
      >
        <span data-kcal className={`@max-xs/values:basis-full ${columns.kcal}`}>
          {m.kcal_amount({ kcal: formatWhole(values.kcal) })}
        </span>{" "}
        <span
          ref={line}
          className={`flex grow @max-xs/values:flex-wrap @xs/values:basis-[min-content] ${columns.line}`}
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
  line: "@max-[13.6rem]/values:contents",
}
// Only the rows of the pot have four. On a phone they have a line of their own, which starts under the color of the food
// where four long values do not fit under its name.
const FOUR_MACROS = {
  root: "",
  kcal: "@max-[30rem]/pot:basis-full",
  contents: "@max-[30rem]/pot:contents",
  space: "@max-[30rem]/pot:hidden",
  line: "@max-[30rem]/pot:min-w-0 @max-[30rem]/pot:flex-nowrap @max-[30rem]/pot:basis-full @max-[30rem]/pot:gap-x-3 @max-[30rem]/pot:data-[fit=tight]:gap-x-2.5 @max-[30rem]/pot:data-[fit=columns]:grid @max-[30rem]/pot:data-[fit=columns]:grid-cols-[max-content_max-content] @max-[30rem]/pot:data-[fit=columns]:justify-items-start @max-[23rem]/pot:-ms-12 @max-[23rem]/pot:mt-1.5",
}

/**
 * Says in `data-fit` how the four macros of a food fit in its line on a phone: with 12px between them, `tight` with 10,
 * or in two `columns`. CSS cannot choose between the three by the length of the numbers. Neither the line nor the macros
 * change width with the answer, so it never has to be asked twice.
 */
function useFit(isOn: boolean) {
  const line = useRef<HTMLSpanElement>(null)
  // After each change, and before the list measures its rows to slide them.
  useLayoutEffect(() => {
    if (isOn && line.current) fit(line.current)
  })
  // The size of the window and the font change without a render. A ResizeObserver would make the list, which has one too,
  // change its height after it was observed.
  useEffect(() => {
    if (!isOn) return
    const refit = () => line.current && fit(line.current)
    window.addEventListener("resize", refit)
    document.fonts.addEventListener("loadingdone", refit)
    return () => {
      window.removeEventListener("resize", refit)
      document.fonts.removeEventListener("loadingdone", refit)
    }
  }, [isOn])
  return line
}

/** The smallest space that each one needs between two macros. */
const FITS = [
  ["wide", 12],
  ["tight", 10],
] as const

function fit(line: HTMLElement) {
  const macros = [...line.querySelectorAll("[data-macro]")].map(
    (macro) => macro.getBoundingClientRect().width
  )
  const room = line.getBoundingClientRect().width - macros.reduce((sum, width) => sum + width, 0)
  const gap = room / (macros.length - 1)
  const [name] = FITS.find(([, smallest]) => gap >= smallest) ?? ["columns"]
  line.dataset.fit = name
}

/** Between 6 and 12px. The two parts can break, so the smallest width of the pair counts only one. */
const Space = ({ className }: { className: string }) => (
  <span className={`flex h-0 grow flex-wrap ${className}`}>
    <span className="w-1.5" />
    <span className="w-1.5" />
  </span>
)
