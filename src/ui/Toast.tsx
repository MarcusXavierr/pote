import {
  createContext,
  type Dispatch,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { m } from "../paraglide/messages.js"
import { Icon } from "./Icon"

const TOAST_MS = 8000

/** The longest time between the two taps of a double tap. */
export const DOUBLE_TAP_MS = 400

export type Toast = {
  /** Only the look, and how urgently a screen reader says it. */
  tone: "error" | "neutral"
  message: string
  /** At most one, such as undoing. Pressing it closes the toast. */
  action?: { label: string; onClick: () => void }
}

type OpenToast = { id: number; toast: Toast }

/** Shows a toast, and gives the function that says whether it is still open. */
type ShowToast = (toast: Toast) => () => boolean

const ToastContext = createContext<ShowToast | null>(null)
const ToastPlaceContext = createContext<Dispatch<SetStateAction<HTMLElement | null>> | null>(null)

/**
 * Shows one toast at a time: a new one replaces the current one. Each closes by itself, and waits while the
 * pointer or the focus is on it. It shows at the bottom of the page or, while a dialog is open, inside it.
 *
 * One with an action comes back after a new one that has none, because its action can be the only way to undo.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<OpenToast>()
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const lastId = useRef(0)
  /** The last one is on the screen, and the one before it waits. A ref, to be right before React renders. */
  const open = useRef<OpenToast[]>([])

  const change = useCallback((toasts: OpenToast[]) => {
    open.current = toasts
    setCurrent(toasts.at(-1))
  }, [])

  const show = useCallback<ShowToast>(
    (toast) => {
      lastId.current += 1
      const id = lastId.current
      const waiting = toast.action ? [] : open.current.filter((other) => other.toast.action)
      change([...waiting, { id, toast }])
      return () => open.current.some((other) => other.id === id)
    },
    [change]
  )

  // By id, so a late timer never closes the toast that replaced its own.
  const close = useCallback(
    (id: number) => change(open.current.filter((other) => other.id !== id)),
    [change]
  )

  // The second tap of a double tap would fall on the X of the toast that comes back, and with it goes the only way to
  // undo. A click from the keyboard has no `detail`, and is never that tap.
  const lastTap = useRef(Number.NEGATIVE_INFINITY)
  function dismiss(id: number, { detail, timeStamp }: MouseEvent) {
    if (detail !== 0 && timeStamp - lastTap.current < DOUBLE_TAP_MS) return
    lastTap.current = timeStamp
    close(id)
  }

  const region = (
    <div
      aria-live="polite"
      // At the bottom of a dialog it would cover the button that it asks to press again.
      className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${place ? "top-3 sm:top-6" : "bottom-6"}`}
    >
      {current && (
        <ToastCard
          key={current.id}
          id={current.id}
          toast={current.toast}
          onClose={close}
          onDismiss={dismiss}
        />
      )}
    </div>
  )
  return (
    <ToastContext value={show}>
      <ToastPlaceContext value={setPlace}>{children}</ToastPlaceContext>
      {place ? createPortal(region, place) : region}
    </ToastContext>
  )
}

/**
 * Only for `Dialog`. While it is on the page, the toast shows here: a modal covers everything outside it, and
 * nobody could read a toast there or close it.
 */
export function ToastPlace() {
  const setPlace = useContext(ToastPlaceContext)
  if (!setPlace) throw new Error("ToastPlace needs a ToastProvider")
  const register = useCallback(
    (element: HTMLDivElement) => {
      setPlace(element)
      return () => setPlace((place) => (place === element ? null : place))
    },
    [setPlace]
  )
  return <div ref={register} />
}

/** Returns the function that shows a toast. It never changes, so effects can depend on it. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext)
  if (!show) throw new Error("useToast needs a ToastProvider")
  return show
}

type ToastCardProps = {
  id: number
  toast: Toast
  onClose: (id: number) => void
  /** Its X. */
  onDismiss: (id: number, event: MouseEvent) => void
}

function ToastCard({ id, toast, onClose, onDismiss }: ToastCardProps) {
  const { tone, message, action } = toast
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const isWaiting = hovered || focused

  useEffect(() => {
    if (isWaiting) return
    const timer = setTimeout(() => onClose(id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [isWaiting, id, onClose])

  function act(event: MouseEvent) {
    onClose(id)
    // The button goes away with the toast. An open dialog keeps the focus, on its X.
    const dialog = event.currentTarget.closest("dialog")
    const next = dialog?.querySelector("button") ?? document.querySelector("h1")
    next?.focus({ preventScroll: true })
    action?.onClick()
  }

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
      className="bg-toast-bg text-toast-ink shadow-toast pointer-events-auto flex min-h-14 w-full max-w-110 items-center gap-3 rounded-lg py-2 ps-4 pe-2"
    >
      {tone === "error" ? (
        <span className="bg-toast-error text-toast-bg flex size-8 flex-none items-center justify-center rounded-full">
          <Icon name="alert" />
        </span>
      ) : (
        <Icon
          name="check"
          size={20}
          // On a phone the text needs the place, to stay on one line with the action.
          className={`text-toast-ink-muted flex-none ${action ? "max-sm:hidden" : ""}`}
        />
      )}
      <p className="text-body flex-1 wrap-anywhere">{message}</p>
      {action && (
        <button
          type="button"
          onClick={act}
          className="text-label hover:text-toast-ink-muted -mx-2 min-h-11 flex-none rounded-full px-2 underline underline-offset-4 transition-colors"
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label={m.close()}
        onClick={(event) => onDismiss(id, event)}
        className="text-toast-ink-muted hover:text-toast-ink flex size-11 flex-none items-center justify-center rounded-full transition-colors"
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
