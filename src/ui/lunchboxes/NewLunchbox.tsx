import { useMatchRoute } from "@tanstack/react-router"
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useState,
} from "react"

type NewLunchboxValue = readonly [
  id: string | undefined,
  setId: Dispatch<SetStateAction<string | undefined>>,
]

const NewLunchboxContext = createContext<NewLunchboxValue | null>(null)

/**
 * Remembers which lunchbox was just saved, until the person leaves the page of the lunchboxes. It goes above the
 * pages, because the builder saves it and another page shows it.
 */
export function NewLunchboxProvider({ children }: { children: ReactNode }) {
  const value = useState<string>()
  const [, setId] = value
  const isListOpen = Boolean(useMatchRoute()({ to: "/marmitas" }))

  const [wasListOpen, setWasListOpen] = useState(isListOpen)
  // Here, and not when the page unmounts, which React also does once in development as it opens.
  if (isListOpen !== wasListOpen) {
    setWasListOpen(isListOpen)
    if (!isListOpen) setId(undefined)
  }

  return <NewLunchboxContext value={value}>{children}</NewLunchboxContext>
}

/** The id of the lunchbox that was just saved, and the function that changes it. */
export function useNewLunchbox(): NewLunchboxValue {
  const value = useContext(NewLunchboxContext)
  if (!value) throw new Error("useNewLunchbox needs a NewLunchboxProvider above it")
  return value
}
