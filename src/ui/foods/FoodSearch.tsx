import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { Food } from "../../core/domain/food"
import { searchFoods } from "../../core/domain/searchFoods"
import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { SearchField } from "../Field"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { FoodResults, LoadingFoodResults, type PotOfSearch } from "./FoodResults"
import { useFoods } from "./useFoods"

type FoodSearchProps = {
  /** What the search does with the pot. Undefined while the pot is being read. */
  pot: PotOfSearch | undefined
}

/** The panel where people find a food by any of its names, and put it in the pot. */
export function FoodSearch({ pot }: FoodSearchProps) {
  const [text, setText] = useState("")
  const [added, setAdded] = useState("")
  const title = useRef<HTMLHeadingElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const { data: foods, isPending, isError, refetch } = useFoods()
  // Without the foods, it still tells whether there is enough text to search.
  const matches = searchFoods(foods ?? [], text)
  const found = foods && matches

  // The page arrives as HTML, so on a slow connection people type before React starts and sees it.
  useEffect(() => setText(field.current?.value ?? ""), [])

  function tryAgain() {
    void refetch()
    // The button goes away with the notice.
    title.current?.focus({ preventScroll: true })
  }

  function add(food: Food) {
    flushSync(() => {
      pot?.add(food)
      setAdded(m.foods_added({ food: food.name }))
      setText("")
    })
    const heading = title.current
    if (!heading) return
    // Not the field: on a phone, the keyboard would cover the new row.
    heading.focus({ preventScroll: true })
    // Without the results the page is shorter, and the browser can leave it anywhere.
    if (heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ behavior: "instant" })
  }

  function type(typed: string) {
    setText(typed)
    // So that adding the same food again is announced again.
    setAdded("")
  }

  return (
    <section aria-labelledby="food-search" className="flex flex-col gap-3">
      <h2 id="food-search" ref={title} tabIndex={-1} className="text-section">
        {m.foods_title()}
      </h2>
      <SearchField
        ref={field}
        label={m.foods_search()}
        value={text}
        onChange={type}
        autoComplete="off"
      />
      {/* Always here, because screen readers only announce what changes in it. */}
      <output className={found?.length === 0 ? "text-support text-ink-muted px-4" : "sr-only"}>
        {found ? describeCount(found.length) : added}
      </output>
      {isError && (
        <Notice
          action={
            <Button variant="raised" onClick={tryAgain}>
              {m.foods_try_again()}
            </Button>
          }
        >
          {m.foods_failed()}
        </Notice>
      )}
      {isPending && matches && <LoadingFoodResults />}
      {/* The key opens the first result of each new search. */}
      {found && found.length > 0 && (
        <FoodResults key={text} matches={found} pot={pot && { ...pot, add }} />
      )}
    </section>
  )
}

const describeCount = (count: number) =>
  count === 0 ? m.foods_none() : m.foods_found({ count: formatWhole(count) })
