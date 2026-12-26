import { useLocation, useRouter, useRouterState } from "@tanstack/react-router"
import { useEffect, useLayoutEffect, useMemo } from "react"
import { openPotLink, toPotLink } from "../../core/domain/potLink"
import { m as messages } from "../../paraglide/messages.js"
import { stringifyPlainSearch } from "../plainSearch"
import { useToast } from "../Toast"
import { usePotEditor } from "./PotProvider"
import { usePotData } from "./usePot"

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The `m` of this entry is the pot of this browser, which is saved with more than the address has. */
    ownPot?: boolean
  }
}

/**
 * Shows the pot that the address of the builder asks for: with `m`, the one of the link, and without it, the
 * person's own. An `m` that this browser wrote for the person's own pot is also their own, in its newest version.
 *
 * `isSettled` is false while the pot of `usePot` is not that one yet, and nothing of it should be on the screen.
 */
export function usePotAddress(): { isSettled: boolean } {
  const { own, link, dispatch } = usePotEditor()
  const { isBuilder, m, linkM } = useEntry()
  const { goals, foods, hasFoods } = usePotData()
  const showToast = useToast()

  // The page is still here for a moment when the address is already the one of the next page.
  const isSettled =
    !isBuilder || (linkM === undefined ? link === null : link?.m === linkM && link.goals === goals)
  // The person's own opens first, because it stays under the one of the link.
  const isWaiting = !own || (linkM !== undefined && !hasFoods)

  // Before the browser paints, or a visit from the menu would show another pot for a moment.
  useLayoutEffect(() => {
    if (isSettled || isWaiting) return
    if (linkM === undefined) {
      dispatch({ type: "showOwn", m })
      return
    }
    const draft = openPotLink(linkM, { catalog: foods, goals })
    if (draft) {
      const editor = { draft, past: [], changed: false, unreadable: false }
      dispatch({ type: "openLink", link: { m: linkM, goals, editor } })
      return
    }
    dispatch({ type: "showOwn", m })
    showToast({ tone: "error", message: messages.pot_link_refused() })
  }, [isSettled, isWaiting, linkM, m, foods, goals, dispatch, showToast])

  return { isSettled }
}

/** What the browser keeps for this place in its history, and whether that asks for the person's own pot. */
function useEntry() {
  const { pathname, search, state } = useLocation()
  const { own, ownM } = usePotEditor()
  const { link: ownLink, isStored } = useOwnLink()
  const written = "m" in search ? search.m : undefined
  // Two of them are a list, and as wrong as an empty one.
  const m = written === undefined || typeof written === "string" ? written : ""
  const isMarked = state.ownPot === true
  const hasOwn = own?.changed || isStored
  const isOwn = m === undefined || m === ownM || m === ownLink || (isMarked && hasOwn)
  return {
    isBuilder: pathname === "/",
    search,
    m,
    isMarked,
    /** The `m` of a link. Undefined when the address asks for the person's own pot. */
    linkM: isOwn ? undefined : m,
  }
}

/**
 * The query of this page with the pot of this moment, for the same page in the other language. The address is a little
 * late, and an older pot in it would open there as the one of a link, without its locks and its lunchbox.
 */
export function useNewestSearch(): string {
  const { history } = useRouter()
  const { own, link } = usePotEditor()
  const { link: ownLink } = useOwnLink()
  const { isBuilder, search, m, linkM } = useEntry()
  const isLate = isBuilder && own && !link && linkM === undefined && m !== ownLink
  // The history has it as text, letter by letter.
  return isLate ? stringifyPlainSearch({ ...search, m: ownLink }) : history.location.search
}

/** The person's own pot as a link, and whether the browser has it saved. Undefined while that is not known. */
function useOwnLink() {
  const { own, saved, stored } = usePotEditor()
  const pot = own?.draft.pot
  const link = useMemo(() => pot && toPotLink(pot), [pot])
  if (!own?.changed) return { link, isStored: Boolean(stored) && own?.unreadable === false }
  return { link, isStored: saved?.draft === own.draft ? saved.isStored : undefined }
}

/**
 * How long the pot stays the same before it goes to the address. The router works for each write, and in the middle of
 * fast taps that would hold the animations back. It also keeps the writes under 75 in 30 seconds: Safari refuses more
 * than 100 changes of the address in 10 seconds, or in 30 in older versions, and the router would never recover.
 */
const PAUSE_MS = 400

/**
 * Writes the person's own pot in the address after each change, without new entries in the history. Only for the
 * builder, when it is settled. It is a component so that only it renders again while the router works.
 */
export function PotAddress() {
  const router = useRouter()
  const { own, link: linkOver, ownM, dispatch } = usePotEditor()
  const entry = useEntry()
  const { link: m, isStored } = useOwnLink()
  // A change of the address in the middle of a navigation would take its place.
  const isIdle = useRouterState({ select: ({ status }) => status === "idle" })

  const isMarked = Boolean(isStored) && m !== undefined
  const isWritten = entry.m === m && entry.isMarked === isMarked
  // The first change of a link. Until the address is the one of their own pot, a reload would show the link again, as if
  // the change was lost. The next ones can wait, because a marked entry opens the newest pot.
  const isFirst = isMarked && Boolean(own?.changed) && entry.m !== undefined && !entry.isMarked
  // Only after the save ended, because the mark says how it did.
  const canWrite = entry.isBuilder && !linkOver && isStored !== undefined && isIdle

  useEffect(() => {
    if (!canWrite) return
    if (isWritten) {
      if (ownM !== m) dispatch({ type: "wroteAddress", m })
      return
    }
    const timer = setTimeout(
      () => {
        // The person can have left meanwhile, and React may not know yet.
        if (router.latestLocation.pathname !== "/" || router.stores.status.get() !== "idle") return
        dispatch({ type: "wroteAddress", m })
        // Through the router, which hears any other change of the address and would open the page again.
        void router.navigate({
          to: "/",
          search: (others: object) => ({ ...others, m }),
          hash: true,
          state: (state) => ({ ...state, ownPot: isMarked }),
          replace: true,
          resetScroll: false,
          viewTransition: false,
        })
      },
      isFirst ? 0 : PAUSE_MS
    )
    return () => clearTimeout(timer)
  }, [canWrite, isWritten, isFirst, isMarked, m, ownM, router, dispatch])

  return null
}
