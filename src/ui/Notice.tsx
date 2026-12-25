import type { ReactNode } from "react"
import { Icon } from "./Icon"

type NoticeProps = {
  children: ReactNode
  /** A button that solves what the notice says. */
  action?: ReactNode
  /** The action is small, and stays beside the text on a phone too. */
  isActionSmall?: boolean
  className?: string
}

/**
 * Something worth knowing that blocks nothing, such as going over a goal, or a failure that its action
 * solves. The error of a field goes in the field.
 */
export function Notice({ children, action, isActionSmall = false, className = "" }: NoticeProps) {
  return (
    <div
      className={`bg-surface-sunken flex items-center gap-x-4 gap-y-3 rounded-md px-4 py-3 ${isActionSmall ? "" : "flex-wrap"} ${className}`}
    >
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <Icon name="notice" className="mt-px flex-none" />
        <output className="text-label font-bold">{children}</output>
      </div>
      {action}
    </div>
  )
}
