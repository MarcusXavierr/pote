import {
  createContext,
  type Dispatch,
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

export type Toast = {
  /** Only the look, and how urgently a screen reader says it. */
  tone: "error" | "neutral"
  message: string
}

const ToastContext = createContext<((toast: Toast) => void) | null>(null)
const ToastPlaceContext = createContext<Dispatch<SetStateAction<HTMLElement | null>> | null>(null)

/**
 * Shows one toast at a time: a new one replaces the current one. Each closes by itself, and waits while the
 * pointer or the focus is on it. It shows at the bottom of the page or, while a dialog is open, inside it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; toast: Toast } | null>(null)
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const lastId = useRef(0)

  const show = useCallback((toast: Toast) => {
    lastId.current += 1
    setCurrent({ id: lastId.current, toast })
  }, [])

  // By id, so a late timer never closes the toast that replaced its own.
  const close = useCallback((id: number) => {
    setCurrent((shown) => (shown?.id === id ? null : shown))
  }, [])

  const region = (
    <div
      aria-live="polite"
      // At the bottom of a dialog it would cover the button that it asks to press again.
      className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${place ? "top-3 sm:top-6" : "bottom-6"}`}
    >
      {current && (
        <ToastCard key={current.id} id={current.id} toast={current.toast} onClose={close} />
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
export function useToast(): (toast: Toast) => void {
  const show = useContext(ToastContext)
  if (!show) throw new Error("useToast needs a ToastProvider")
  return show
}

type ToastCardProps = { id: number; toast: Toast; onClose: (id: number) => void }

function ToastCard({ id, toast, onClose }: ToastCardProps) {
  const { tone, message } = toast
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const isWaiting = hovered || focused

  useEffect(() => {
    if (isWaiting) return
    const timer = setTimeout(() => onClose(id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [isWaiting, id, onClose])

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
        <Icon name="check" size={20} className="text-toast-ink-muted flex-none" />
      )}
      <p className="text-body flex-1 wrap-anywhere">{message}</p>
      <button
        type="button"
        aria-label={m.close()}
        onClick={() => onClose(id)}
        className="text-toast-ink-muted hover:text-toast-ink flex size-11 flex-none items-center justify-center rounded-full transition-colors"
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
