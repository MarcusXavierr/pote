import { useNavigate } from "@tanstack/react-router"
import { AnimatePresence, useIsPresent } from "motion/react"
import * as motion from "motion/react-m"
import {
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { matchesSearch, type MealFilter } from "../../core/domain/findLunchboxes"
import { copyLunchbox, type Lunchbox } from "../../core/domain/lunchbox"
import type { PotDraft, PotEdit } from "../../core/domain/potEditor"
import { m } from "../../paraglide/messages.js"
import { getEnterTransition, getExitTransition } from "../animation"
import { Button } from "../Button"
import { Choice } from "../Choice"
import { SearchField } from "../Field"
import { FoodsFailed } from "../foods/FoodsFailed"
import { formatWhole } from "../formatWhole"
import { Notice } from "../Notice"
import { usePot } from "../pot/usePot"
import { PageLink } from "../TextLink"
import { useToast } from "../Toast"
import { useSlidingItems } from "../useSlidingItems"
import { useDeleteLunchbox } from "./DeletedLunchboxes"
import { explainFailure } from "./explainFailure"
import { CARD_ROWS, LoadingLunchboxCard, LunchboxCard } from "./LunchboxCard"
import { useNewLunchbox } from "./NewLunchbox"
import { RenameDialog } from "./RenameDialog"
import {
  type LunchboxesView,
  type OpenLunchbox,
  useLunchboxes,
  useLunchboxStore,
} from "./useLunchboxes"

const GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5.5 lg:grid-cols-3"

/** The page of the saved lunchboxes. */
export function LunchboxesPage() {
  const view = useLunchboxes()
  const pot = usePot()
  const openBuilder = useOpenBuilder()
  const title = useRef<HTMLHeadingElement>(null)
  const edit = pot.status === "ready" ? pot.edit : undefined

  function start() {
    edit?.({ type: "startOver" })
    void openBuilder()
  }

  return (
    <>
      <PageTitle
        titleRef={title}
        count={view.status === "ready" ? view.lunchboxes.length : 0}
        onStart={edit && start}
      />
      <div className="mt-6 sm:mt-7">
        {view.status === "loading" && <Loading />}
        {view.status === "unreadable" && <Notice>{m.lunchboxes_unreadable()}</Notice>}
        {view.status === "ready" && (
          <Lunchboxes
            {...view}
            edit={edit}
            focusTitle={() => title.current?.focus({ preventScroll: true })}
          />
        )}
      </div>
    </>
  )
}

/** Opens the builder with the focus on its title, because the button that opened it is gone. */
function useOpenBuilder() {
  const navigate = useNavigate()
  return async () => {
    await navigate({ to: "/" })
    document.querySelector("h1")?.focus({ preventScroll: true })
  }
}

type PageTitleProps = {
  titleRef: Ref<HTMLHeadingElement>
  /** 0 while there is nothing to count. */
  count: number
  /** Undefined while the pot is being read. */
  onStart: (() => void) | undefined
}

/** The title, how many are saved and, when there are some, the button that starts another. */
const PageTitle = ({ titleRef, count, onStart }: PageTitleProps) => (
  <>
    <div className="flex items-center justify-between gap-3">
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-title max-sm:text-[1.5rem] max-[22.5rem]:text-[1.375rem]"
      >
        {m.lunchboxes_title()}
      </h1>
      {count > 0 && (
        <Button
          variant="primary"
          icon="plus"
          aria-label={m.lunchbox_start()}
          disabled={!onStart}
          // Taller than the title, it would push away the line below. The margins leave the row as tall as the title, and
          // are not the same because the middle of the letters is above the middle of their line.
          className="-mt-3.25 -mb-2.5 flex-none"
          onClick={onStart}
        >
          <span className="sm:hidden">{m.lunchbox_start_short()}</span>
          <span className="max-sm:hidden">{m.lunchbox_start()}</span>
        </Button>
      )}
    </div>
    <p className="text-ink-muted mt-1 sm:mt-2">
      {count === 0 ? (
        m.lunchboxes_intro()
      ) : (
        <>
          {count === 1
            ? m.lunchboxes_count_one()
            : m.lunchboxes_count_many({ count: formatWhole(count) })}
          <span className="max-sm:hidden">
            {" · "}
            {m.lunchboxes_tip_before()}{" "}
            <strong className="text-ink font-extrabold">{m.lunchbox_use()}</strong>{" "}
            {m.lunchboxes_tip_after()}
          </span>
        </>
      )}
    </p>
  </>
)

const Loading = () => (
  <>
    <div className="noscript:hidden">
      <div className={SEARCH_ROW}>
        <span className="bg-surface-sunken block h-13 rounded-full sm:flex-1" />
        <span className="bg-surface-sunken block h-11 w-65 flex-none rounded-full" />
      </div>
      <div className={`mt-5 ${GRID}`}>
        <LoadingLunchboxCard />
        <LoadingLunchboxCard />
        <LoadingLunchboxCard />
      </div>
    </div>
    {/* Without JavaScript nothing will ever be read. */}
    <div className="noscript:block hidden">
      <Empty />
    </div>
  </>
)

const SEARCH_ROW = "flex flex-col gap-3 sm:flex-row sm:items-center"

type LunchboxesProps = Extract<LunchboxesView, { status: "ready" }> & {
  /** Changes the pot of the builder. Undefined while it is being read. */
  edit: ((edit: PotEdit) => void) | undefined
  /** For when what has the focus goes away. */
  focusTitle: () => void
}

/** The search and the cards it finds, or that there is nothing. */
function Lunchboxes({ edit, focusTitle, ...view }: LunchboxesProps) {
  const { lunchboxes, damaged, foods, readAt, foodsFailed, loadFoodsAgain } = view
  const [text, setText] = useState("")
  const [meal, setMeal] = useState<MealFilter>("all")
  const found = lunchboxes.filter(({ lunchbox }) => matchesSearch(lunchbox, { text, meal }))
  // Another meal can have the name, and then it is only the filter that hides it.
  const isNameSaved = lunchboxes.some(({ lunchbox }) =>
    matchesSearch(lunchbox, { text, meal: "all" })
  )
  const [newId] = useNewLunchbox()
  const { cards, renaming, setRenaming, use, duplicate, remove } = useCardActions({
    found,
    lunchboxes,
    focusTitle,
  })

  if (lunchboxes.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {damaged > 0 && <Notice>{describeDamaged(damaged)}</Notice>}
        {damaged > 0 ? <BuildLink /> : <Empty />}
      </div>
    )
  }

  function tryAgain() {
    loadFoodsAgain()
    // The button goes away with the notice.
    cards.current?.querySelector("ul")?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col gap-5">
      {damaged > 0 && <Notice>{describeDamaged(damaged)}</Notice>}
      {foodsFailed && <FoodsFailed onTryAgain={tryAgain} />}
      <div className={SEARCH_ROW}>
        <SearchField
          label={m.lunchboxes_search()}
          value={text}
          onChange={setText}
          autoComplete="off"
          className="sm:flex-1"
        />
        <Choice
          legend={m.lunchboxes_filter()}
          hideLegend
          name="meal-filter"
          options={[
            { value: "all", label: m.lunchboxes_all() },
            { value: "lunch", label: m.goals_lunch() },
            { value: "dinner", label: m.goals_dinner() },
          ]}
          value={meal}
          onChange={setMeal}
        />
      </div>
      <div ref={cards}>
        {/* Always here, so that a screen reader says it when it comes. */}
        <output>
          {found.length === 0 && (
            <span className="bg-surface-sunken text-ink-muted block rounded-xl px-5 py-10 text-center">
              {isNameSaved ? m.lunchboxes_no_meal() : m.lunchboxes_no_name()}
            </span>
          )}
        </output>
        {/* Another search is another list, which appears still. */}
        <CardList key={`${meal} ${text}`} ids={found.map(({ lunchbox }) => lunchbox.id)}>
          {found.map(({ lunchbox, draft }) => (
            <CardItem key={lunchbox.id}>
              <LunchboxCard
                lunchbox={lunchbox}
                draft={draft}
                foods={foods}
                now={readAt}
                foodsFailed={foodsFailed}
                isNew={lunchbox.id === newId}
                onUse={edit && draft && ((event) => use(event, draft, edit))}
                onRename={() => setRenaming(lunchbox)}
                onDuplicate={() => duplicate(lunchbox)}
                onDelete={() => remove(lunchbox)}
              />
            </CardItem>
          ))}
        </CardList>
      </div>
      {renaming && (
        <RenameDialog
          lunchbox={renaming}
          onClosed={() => {
            setRenaming(undefined)
            // The browser gives the focus back to the card, unless it is gone.
            if (document.activeElement === document.body) focusTitle()
          }}
        />
      )}
    </div>
  )
}

const findCard = (cards: RefObject<HTMLElement | null>, id: string) =>
  cards.current?.querySelector(`#${CSS.escape(`lunchbox-${id}`)}`)?.closest("article")

/** The slide of the cards, and the time between the two taps of a double tap. */
const MOVING_MS = 400

type CardActionsOptions = {
  found: readonly OpenLunchbox[]
  /** All that are saved, found or not. */
  lunchboxes: readonly OpenLunchbox[]
  focusTitle: () => void
}

/** What the buttons of a card do, and where the focus goes when a card comes or leaves. */
function useCardActions({ found, lunchboxes, focusTitle }: CardActionsOptions) {
  const cards = useRef<HTMLDivElement>(null)
  const [renaming, setRenaming] = useState<Lunchbox>()
  const [newId] = useNewLunchbox()
  const copyId = useRef<string>(undefined)
  const { lunchboxStore, readAgain } = useLunchboxStore()
  const deleteLunchbox = useDeleteLunchbox()
  const showToast = useToast()
  const openBuilder = useOpenBuilder()

  // When a card last came or left, which makes the others slide.
  const count = lunchboxes.length
  const lastMove = useRef({ count, time: Number.NEGATIVE_INFINITY })
  useLayoutEffect(() => {
    if (lastMove.current.count !== count) lastMove.current = { count, time: performance.now() }
  }, [count])

  // The button that saved it went away with its page.
  useEffect(() => {
    if (newId !== undefined) findCard(cards, newId)?.focus({ preventScroll: true })
  }, [newId])

  // In each render, because the copy comes when the list is read again.
  useEffect(() => {
    const id = copyId.current
    if (id === undefined || !lunchboxes.some(({ lunchbox }) => lunchbox.id === id)) return
    // Also when the search hides it, or it would take the focus from the search later.
    copyId.current = undefined
    const card = findCard(cards, id)
    if (!card) return
    card.scrollIntoView({ block: "nearest" })
    card.focus({ preventScroll: true })
  })

  async function use(event: MouseEvent, draft: PotDraft, edit: (edit: PotEdit) => void) {
    // The second tap of a double tap on "Excluir" can fall on this button while its card slides under the finger. It
    // would replace the pot, and there is no way back. A click from the keyboard has no `detail`, and is never that tap.
    if (event.detail !== 0 && performance.now() - lastMove.current.time < MOVING_MS) return
    edit({ type: "use", draft })
    if (draft.lunchboxId !== undefined) {
      // The pot opens even if this fails, and the draft, which is saved too, says that the browser refuses.
      await lunchboxStore
        .change(draft.lunchboxId, { lastUsedAt: new Date().toISOString() })
        .catch(() => undefined)
    }
    await openBuilder()
    // Only now, or the cards would change places in the page that is leaving.
    await readAgain()
  }

  async function duplicate(lunchbox: Lunchbox) {
    const copy = copyLunchbox(lunchbox, {
      id: crypto.randomUUID(),
      now: new Date(),
      format: (name) => m.lunchbox_copy({ name }),
    })
    const problem = await explainFailure(lunchboxStore.save(copy))
    if (problem) {
      showToast({ tone: "error", message: problem })
      return
    }
    copyId.current = copy.id
    await readAgain()
  }

  async function remove(lunchbox: Lunchbox) {
    const index = found.findIndex((other) => other.lunchbox.id === lunchbox.id)
    const next = found[index + 1] ?? found[index - 1]
    if (!(await deleteLunchbox(lunchbox))) return
    // The button that has the focus leaves with its card.
    const nextCard = next && findCard(cards, next.lunchbox.id)
    if (nextCard) nextCard.focus({ preventScroll: true })
    else focusTitle()
  }

  return { cards, renaming, setRenaming, use, duplicate, remove }
}

type CardListProps = { ids: readonly string[]; children: ReactNode }

/** The cards that enter and leave make the others slide, from one column to another too. */
function CardList({ ids, children }: CardListProps) {
  const { list, box } = useSlidingItems<HTMLDivElement>(ids)
  return (
    <div ref={box}>
      <ul ref={list} tabIndex={-1} className={`relative ${GRID}`}>
        <AnimatePresence initial={false}>{children}</AnimatePresence>
      </ul>
    </div>
  )
}

/** As the rows of the pot: the `<li>` slides and what is in it fades, so that they never write to the same element. */
function CardItem({ children }: { children: ReactNode }) {
  const isPresent = useIsPresent()
  const item = useRef<HTMLLIElement>(null)
  const rows = useRef("")

  // Out of the grid while it leaves, the card keeps the heights of the rows that it shared, or its texts would jump.
  useLayoutEffect(() => {
    const card = item.current?.querySelector("article")
    if (!card) return
    card.style.gridTemplateRows = isPresent ? "" : rows.current
    if (isPresent) rows.current = getSharedRows(card)
  })

  return (
    <li
      ref={item}
      inert={!isPresent}
      aria-hidden={!isPresent}
      className={`${CARD_ROWS} ${isPresent ? "" : "absolute"}`}
    >
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0, transition: getEnterTransition() }}
        exit={{ opacity: 0, transition: getExitTransition() }}
        className={`h-full ${CARD_ROWS}`}
      >
        {children}
      </motion.div>
    </li>
  )
}

/** Empty on a phone, where each card has its own rows. */
function getSharedRows(card: HTMLElement): string {
  if (!getComputedStyle(card).gridTemplateRows.startsWith("subgrid")) return ""
  const heights = [...card.children].map(
    (part) =>
      part.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(part).marginTop)
  )
  return heights.map((height) => `${height}px`).join(" ")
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
