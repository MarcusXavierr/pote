import type { ReactNode } from "react"

export function PageIntro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      {/* It takes the focus when the button of a toast goes away. */}
      <h1 tabIndex={-1} className="text-title">
        {title}
      </h1>
      <p className="text-ink-muted mt-2 max-w-[40em] text-pretty">{children}</p>
    </>
  )
}
