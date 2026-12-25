import type { ReactNode } from "react"
import { Placeholder } from "./Placeholder"

type WhileReadingProps = {
  /** The size of what is coming, for the placeholder. */
  className: string
  /** What to show without JavaScript, where nothing will ever be read. */
  children: ReactNode
}

/**
 * A placeholder that the HTML of the page can have. With JavaScript, a person with saved data never sees the
 * empty state flash, and without it there is no placeholder that stays forever.
 */
export function WhileReading({ className, children }: WhileReadingProps) {
  return (
    <>
      <Placeholder className={`noscript:hidden ${className}`} />
      <span className="noscript:inline hidden">{children}</span>
    </>
  )
}
