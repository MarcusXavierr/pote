import {
  type ReactNode,
  type Ref,
  type SubmitEvent,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react"
import { m } from "../paraglide/messages.js"
import { IconButton } from "./Button"
import { DOUBLE_TAP_MS, ToastPlace } from "./Toast"

/** For after the button of the dialog did its job. The page ignores the second tap of a double tap on it. */
export type DialogHandle = { close: () => void }

/** How far from each other the two taps of a double tap fall. */
const DOUBLE_TAP_PX = 40

/**
 * Covers the place of a tap until it cannot be the first of a double tap any more. The button of the dialog is gone, and
 * the second one would press what the page has there. Nobody sees it, and the rest of the page takes every tap.
 */
function coverSecondTap({ clientX, clientY, timeStamp }: MouseEvent) {
  const cover = document.createElement("div")
  cover.className = "fixed z-50"
  cover.style.inset = `${clientY - DOUBLE_TAP_PX}px auto auto ${clientX - DOUBLE_TAP_PX}px`
  cover.style.width = cover.style.height = `${DOUBLE_TAP_PX * 2}px`
  // Or it would take the focus from the button that opened the dialog.
  cover.addEventListener("mousedown", (event) => event.preventDefault())
  // The last one in the page, to be over a toast too.
  document.body.append(cover)
  setTimeout(() => cover.remove(), timeStamp + DOUBLE_TAP_MS - performance.now())
}

const SIZES = { normal: "sm:w-154", small: "sm:w-110" }

type DialogProps = {
  ref?: Ref<DialogHandle>
  title: string
  /** "small" is for a dialog with one field. On a phone both are the same sheet. */
  size?: keyof typeof SIZES
  children: ReactNode
  /** The button that submits. It stays in sight while the content scrolls. */
  action: ReactNode
  onSubmit: () => void
  /** After it closed and stopped moving. Unmount it then. */
  onClosed: () => void
}

/**
 * The only modal of the site: a window in the middle or, on a phone, a sheet from the bottom. It is open from the
 * moment it is mounted. The person closes it only with the X and Esc, so that a tap outside does not lose what was typed.
 * The movement is in `app.css`.
 */
export function Dialog({
  ref,
  title,
  size = "normal",
  children,
  action,
  onSubmit,
  onClosed,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const content = useRef<HTMLDivElement>(null)
  const contentEnd = useRef<HTMLDivElement>(null)
  const [hasMore, setHasMore] = useState(false)
  const lastTap = useRef<MouseEvent>(undefined)
  useImperativeHandle(ref, () => ({
    close: () => {
      dialog.current?.close()
      // Enter in a field is a click without a place.
      if (lastTap.current?.detail) coverSecondTap(lastTap.current)
    },
  }))

  useEffect(() => {
    if (!contentEnd.current) return
    const observer = new IntersectionObserver(
      (entries) => setHasMore(entries.at(-1)?.isIntersecting === false),
      { root: content.current }
    )
    observer.observe(contentEnd.current)
    return () => observer.disconnect()
  }, [])

  // No cleanup that closes it: in development React runs this twice, and it would close itself.
  useEffect(() => {
    if (!dialog.current || dialog.current.open) return
    // What the scrollbar leaves when it goes away, so that the page behind does not move sideways.
    const { documentElement } = document
    const scrollbar = window.innerWidth - documentElement.clientWidth
    documentElement.style.setProperty("--scrollbar", `${scrollbar}px`)
    dialog.current.showModal()
  }, [])

  async function finishClosing() {
    const animations = dialog.current?.getAnimations({ subtree: true }) ?? []
    await Promise.allSettled(animations.map(({ finished }) => finished))
    onClosed()
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // Not while it closes.
    if (dialog.current?.open) onSubmit()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClickCapture={({ nativeEvent }) => {
        lastTap.current = nativeEvent
      }}
      onClose={finishClosing}
      className="dialog"
    >
      <form
        noValidate
        onSubmit={submit}
        className={`dialog-panel bg-surface shadow-modal mt-auto flex max-h-[92dvh] w-full flex-col rounded-t-xl sm:m-auto sm:max-h-[calc(100dvh-48px)] sm:rounded-xl ${SIZES[size]}`}
      >
        <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-7">
          <h2 id={titleId} className="text-title">
            {title}
          </h2>
          <IconButton
            label={m.close()}
            icon="close"
            className="flex-none"
            onClick={() => dialog.current?.close()}
          />
          <div className={`top-full h-4 bg-linear-to-b ${FADE}`} />
        </div>
        {/* The space above and below is what the fades cover at the ends. Scrolling to a field leaves its help in sight. */}
        <div
          ref={content}
          className="min-h-0 scroll-pt-6 scroll-pb-13 overflow-y-auto overscroll-contain px-5 pt-5 pb-6 sm:px-7 sm:pt-6 sm:pb-7"
        >
          {children}
          <div ref={contentEnd} className="h-px" />
        </div>
        {/* With more below, the fade reaches the last line in sight, or a list cut between two lines would look whole. */}
        <div className="relative flex flex-col px-5 pb-5 sm:flex-row sm:justify-end sm:px-7 sm:pb-7">
          {action}
          <div
            data-testid="fade"
            className={`bottom-full bg-linear-to-t ${hasMore ? "h-10" : "h-6"} ${FADE}`}
          />
        </div>
      </form>
      <ToastPlace />
    </dialog>
  )
}

// Over the content that scrolls, next to the title and the button. It leaves out the scrollbar.
const FADE = "from-surface pointer-events-none absolute inset-x-4 to-transparent"
