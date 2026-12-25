import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { m } from "../paraglide/messages.js"
import { Icon } from "./Icon"

const TOAST_MS = 8000

export type Toast = {
  /** Only the look, and how urgently a screen reader says it. */
  tone: "error" | "neutral"
  message: string
}

const ToastContext = createContext<((toast: Toast) => void) | null>(null)

/**
 * Shows one toast at a time: a new one replaces the current one. Each closes by itself, and waits while the
 * pointer or the focus is on it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ id: number; toast: Toast } | null>(null)
  const lastId = useRef(0)

  const show = useCallback((toast: Toast) => {
    lastId.current += 1
    setCurrent({ id: lastId.current, toast })
  }, [])

  // By id, so a late timer never closes the toast that replaced its own.
  const close = useCallback((id: number) => {
    setCurrent((shown) => (shown?.id === id ? null : shown))
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        {current && (
          <ToastCard key={current.id} id={current.id} toast={current.toast} onClose={close} />
        )}
      </div>
    </ToastContext>
  )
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
        aria-label={m.toast_close()}
        onClick={() => onClose(id)}
        className="text-toast-ink-muted hover:text-toast-ink flex size-11 flex-none items-center justify-center rounded-full transition-colors"
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
