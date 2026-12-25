import { type ToggleEvent, useEffect, useId, useRef } from "react"
import { m } from "../../paraglide/messages.js"
import { prefersLessMotion } from "../animation"
import { IconButton } from "../Button"

/** Between the button and the menu. */
const GAP = 8

type CardMenuProps = {
  /** The id of the name of the lunchbox, because every card has the same menu. */
  describedBy: string
  onRename: () => void
  onDuplicate: () => void
  onDelete: () => void
}

/**
 * The "..." of a card and what it opens. The browser opens and closes it (popover), which gives Esc, the tap outside
 * and the focus back to the button. Browsers without popover get the three buttons always in sight.
 *
 * It always opens below the button. Above it, it would cover the name of the lunchbox that it is about to change.
 */
export function CardMenu({ describedBy, onRename, onDuplicate, onDelete }: CardMenuProps) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // It is placed once, when it opens. Only another width takes it out of place, and the bar of a phone's browser, which
  // comes and goes as the page scrolls, changes the height.
  useEffect(() => {
    let width = window.innerWidth
    function close() {
      if (window.innerWidth === width) return
      width = window.innerWidth
      hide(menu.current)
    }
    window.addEventListener("resize", close)
    return () => window.removeEventListener("resize", close)
  }, [])

  function place({ newState }: ToggleEvent<HTMLDivElement>) {
    if (newState !== "open" || !button.current || !menu.current) return
    const { style } = menu.current
    const { right, bottom } = button.current.getBoundingClientRect()
    style.right = `${document.documentElement.clientWidth - right - window.scrollX}px`
    style.top = `${bottom + GAP + window.scrollY}px`
  }

  /** Near the end of the screen, the page goes up until the whole menu shows, above the place of a toast. */
  function showWhole({ newState }: ToggleEvent<HTMLDivElement>) {
    if (newState !== "open") return
    const behavior = prefersLessMotion() ? "instant" : "smooth"
    menu.current?.scrollIntoView({ block: "nearest", behavior })
  }

  /** The menu closes first, so that the focus is already on "..." when a dialog opens or the card leaves. */
  const choose = (action: () => void) => () => {
    hide(menu.current)
    action()
  }

  return (
    <div className="group/menu flex-none not-supports-[selector(:popover-open)]:w-full">
      <IconButton
        ref={button}
        label={m.lunchbox_more()}
        icon="more"
        aria-describedby={describedBy}
        popoverTarget={id}
        className="group-has-[:popover-open]/menu:bg-line not-supports-[selector(:popover-open)]:hidden"
      />
      <div
        id={id}
        ref={menu}
        popover="auto"
        onBeforeToggle={place}
        onToggle={showWhole}
        className="card-menu bg-surface text-ink border-line shadow-card inset-auto m-0 w-52 scroll-mb-24 flex-col rounded-[20px] border p-1.5 not-supports-[selector(:popover-open)]:w-auto"
      >
        <MenuButton onClick={choose(onRename)}>{m.lunchbox_rename()}</MenuButton>
        <MenuButton onClick={choose(onDuplicate)}>{m.lunchbox_duplicate()}</MenuButton>
        <hr className="border-line mx-2 my-1 border-t not-supports-[selector(:popover-open)]:hidden" />
        <MenuButton onClick={choose(onDelete)}>{m.lunchbox_delete()}</MenuButton>
      </div>
    </div>
  )
}

const MenuButton = ({ onClick, children }: { onClick: () => void; children: string }) => (
  <button
    type="button"
    onClick={onClick}
    className="text-label hover:bg-surface-sunken flex min-h-11 items-center rounded-[14px] px-3.5 text-start transition-colors focus-visible:-outline-offset-2"
  >
    {children}
  </button>
)

// Safari 16 has no popover.
function hide(menu: HTMLElement | null) {
  if ("hidePopover" in HTMLElement.prototype) menu?.hidePopover()
}
