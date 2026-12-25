/** Stands where a number goes while it is being read. `className` gives it the size of the number. */
export function Placeholder({ className }: { className: string }) {
  return <span aria-hidden="true" className={`bg-ink/10 inline-block rounded-sm ${className}`} />
}
