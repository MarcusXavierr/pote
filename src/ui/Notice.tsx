import type { ReactNode } from "react"
import { Icon } from "./Icon"

type NoticeProps = {
  children: ReactNode
  /** A button that solves what the notice says. */
  action?: ReactNode
  className?: string
}

/**
 * Something worth knowing that blocks nothing, such as going over a goal, or a failure that its action
 * solves. The error of a field goes in the field.
 */
export function Notice({ children, action, className = "" }: NoticeProps) {
  return (
    <div
      className={`bg-surface-sunken flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md px-4 py-3 ${className}`}
    >
      <div className="flex flex-1 basis-60 items-start gap-2.5">
        <Icon name="notice" className="mt-px flex-none" />
        <output className="text-label font-bold">{children}</output>
      </div>
      {action}
    </div>
  )
}
