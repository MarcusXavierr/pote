import { useRef } from "react"
import { m } from "../../paraglide/messages.js"
import { FoodsFailed } from "../foods/FoodsFailed"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { PageLink } from "../TextLink"
import { CARD_ROWS, LoadingLunchboxCard, LunchboxCard } from "./LunchboxCard"
import { useNewLunchbox } from "./NewLunchbox"
import { type LunchboxesView, useLunchboxes } from "./useLunchboxes"

const GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5.5 lg:grid-cols-3"

/** The saved lunchboxes, below the title of the page. */
export function LunchboxesPage() {
  const view = useLunchboxes()
  switch (view.status) {
    case "loading":
      return (
        <>
          <div className={`noscript:hidden ${GRID}`}>
            <LoadingLunchboxCard />
            <LoadingLunchboxCard />
            <LoadingLunchboxCard />
          </div>
          {/* Without JavaScript nothing will ever be read. */}
          <div className="noscript:block hidden">
            <Empty />
          </div>
        </>
      )
    case "unreadable":
      return <Notice>{m.lunchboxes_unreadable()}</Notice>
    case "ready":
      return <Lunchboxes {...view} />
  }
}

function Lunchboxes({
  lunchboxes,
  damaged,
  foods,
  foodsFailed,
  loadFoodsAgain,
}: Extract<LunchboxesView, { status: "ready" }>) {
  const [newId] = useNewLunchbox()
  const list = useRef<HTMLUListElement>(null)

  function tryAgain() {
    loadFoodsAgain()
    // The button goes away with the notice.
    list.current?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col gap-4">
      {damaged > 0 && <Notice>{describeDamaged(damaged)}</Notice>}
      {lunchboxes.length > 0 && foodsFailed && <FoodsFailed onTryAgain={tryAgain} />}
      {lunchboxes.length > 0 && (
        <ul ref={list} tabIndex={-1} className={GRID}>
          {lunchboxes.map(({ lunchbox, pot }) => (
            <li key={lunchbox.id} className={CARD_ROWS}>
              <LunchboxCard
                lunchbox={lunchbox}
                pot={pot}
                foods={foods}
                foodsFailed={foodsFailed}
                isNew={lunchbox.id === newId}
              />
            </li>
          ))}
        </ul>
      )}
      {lunchboxes.length === 0 && (damaged > 0 ? <BuildLink /> : <Empty />)}
    </div>
  )
}

const describeDamaged = (count: number) =>
  count === 1
    ? m.lunchboxes_damaged_one()
    : m.lunchboxes_damaged_many({ count: formatWhole(count) })

const Empty = () => (
  <div className="bg-surface-sunken rounded-xl px-5 pt-10 pb-7.5 text-center">
    <p className="text-ink-muted">{m.lunchboxes_none()}</p>
    <BuildLink />
  </div>
)

const BuildLink = () => (
  <p className="py-2.5 font-bold">
    <PageLink to="/">{m.not_found_link()}</PageLink>
  </p>
)
