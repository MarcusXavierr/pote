import { Link, linkOptions, useLocation, useMatchRoute, useRouter } from "@tanstack/react-router"
import { useEffect, useId, useRef } from "react"
import { m } from "../paraglide/messages.js"
import { Icon } from "./Icon"
import { LanguageSwitch } from "./LanguageSwitch"

// Holds the message functions, not their texts: the language is only known while rendering.
const NAV = linkOptions([
  { to: "/", label: m.nav_builder },
  { to: "/marmitas", label: m.nav_lunchboxes },
  { to: "/metas", label: m.nav_goals },
])

/**
 * Whether the builder is open with the person's own pot. Its link then adds nothing to the history, because it goes to
 * the same pot. Over the pot of a link it does, so that Back returns to that one.
 */
const useIsOwnPotOpen = () => useLocation({ select: ({ state }) => state.ownPot === true })

const CURRENT_PAGE = { exact: true, includeSearch: false }

export function SiteHeader() {
  const isOwnPotOpen = useIsOwnPotOpen()
  return (
    <header className="flex flex-wrap items-center gap-2 sm:gap-3">
      <Link to="/" replace={isOwnPotOpen} className="me-auto flex items-center gap-2.5">
        <img src="/favicon.svg" alt="" width={42} height={42} />
        <span className="text-wordmark">
          pote<span className="text-brand">.</span>
        </span>
      </Link>
      <MobileMenu />
      <nav
        aria-label={m.menu_label()}
        className="bg-surface-sunken hidden gap-1 rounded-full p-1 sm:flex"
      >
        {NAV.map(({ to, label }) => (
          <Link
            key={to}
            to={to}
            replace={to === "/" && isOwnPotOpen}
            activeOptions={CURRENT_PAGE}
            className="text-label text-ink-muted aria-[current=page]:bg-surface aria-[current=page]:text-ink flex min-h-11 items-center justify-center rounded-full px-4 whitespace-nowrap transition-colors aria-[current=page]:shadow-sm"
          >
            {label()}
          </Link>
        ))}
      </nav>
      <div className="hidden sm:block">
        <LanguageSwitch />
      </div>
    </header>
  )
}

// Safari 16 has no popover.
function hideList(list: HTMLElement | null) {
  if ("hidePopover" in HTMLElement.prototype) list?.hidePopover()
}

/**
 * The tabs and the language switch in a list, for screens too narrow for them. The browser opens and
 * closes it (popover), because the 404 page never loads JavaScript. Browsers without popover get the
 * list always open, below the logo.
 */
function MobileMenu() {
  const id = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const matchRoute = useMatchRoute()
  const router = useRouter()
  const isOwnPotOpen = useIsOwnPotOpen()
  const current = NAV.find(({ to }) => matchRoute({ to, includeSearch: false }))

  // The header stays on the screen when the page changes, so Back would leave the list open.
  // `pagehide` is for the language links: Back from them restores this document as it was left.
  useEffect(() => {
    const close = () => hideList(listRef.current)
    const unsubscribe = router.subscribe("onBeforeNavigate", ({ pathChanged }) => {
      if (pathChanged) close()
    })
    window.addEventListener("pagehide", close)
    return () => {
      unsubscribe()
      window.removeEventListener("pagehide", close)
    }
  }, [router])

  return (
    <div className="group not-supports-[selector(:popover-open)]:w-full sm:hidden">
      <button
        type="button"
        popoverTarget={id}
        className="bg-surface-sunken text-label text-ink flex min-h-11 items-center gap-1.5 rounded-full px-3.5 not-supports-[selector(:popover-open)]:hidden"
      >
        {current ? current.label() : m.menu_fallback()}
        <Icon
          name="chevron-down"
          size={16}
          className="transition-transform group-has-[:popover-open]:rotate-180 motion-reduce:transition-none"
        />
      </button>
      {/*
        No display class here: it would show the list while it is closed.
        `top-17` is the page's top padding (16px), this row (44px) and an 8px gap.
      */}
      <div
        id={id}
        ref={listRef}
        popover="auto"
        className="bg-surface text-ink shadow-card absolute inset-x-4 top-17 bottom-auto m-0 h-auto w-auto rounded-[20px] border-0 p-1.5 not-supports-[selector(:popover-open)]:static"
      >
        <nav aria-label={m.menu_label()} className="flex flex-col gap-0.5">
          {NAV.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              replace={to === "/" && isOwnPotOpen}
              activeOptions={CURRENT_PAGE}
              // The effect above does not see a click on the page that is already open.
              onClick={() => hideList(listRef.current)}
              className="group/item text-body aria-[current=page]:bg-brand-tint aria-[current=page]:text-brand-strong flex min-h-12 items-center justify-between rounded-[14px] px-4 font-bold aria-[current=page]:font-extrabold"
            >
              {label()}
              <Icon
                name="check"
                className="text-brand-strong invisible group-aria-[current=page]/item:visible"
              />
            </Link>
          ))}
        </nav>
        <div className="border-line mt-1.5 flex items-center justify-between border-t-2 ps-4 pt-1.5">
          <span aria-hidden="true" className="text-label text-ink-muted">
            {m.language_switch_label()}
          </span>
          <LanguageSwitch />
        </div>
      </div>
    </div>
  )
}
