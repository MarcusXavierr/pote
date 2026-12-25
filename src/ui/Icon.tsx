// Both locks share it, so that only the handle changes. The open handle never tilts.
const LOCK_BODY = "M8 11h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3z"

const PATHS = {
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7",
  "chevron-down": "M6 9l6 6 6-6",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M20 20l-3.5-3.5",
  alert: "M12 7v6M12 17h.01",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  // Three dots, a little larger than the point of a line.
  more: [5, 12, 19].map((x) => `M${x} 10.9a1.1 1.1 0 1 0 0 2.2a1.1 1.1 0 1 0 0-2.2`).join(""),
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10.5 11v5M13.5 11v5",
  lock: `${LOCK_BODY}M8 11V7a4 4 0 0 1 8 0v4`,
  unlock: `${LOCK_BODY}M8 11V7a4 4 0 0 1 8 0`,
  restore: "M4 4v5h5M4.6 9a8 8 0 1 1-.6 5",
  info: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5M12 8h.01",
  notice: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16h.01",
  star: "M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.9l-5.5 3 1.2-6.1L3.2 9.6l6.1-.8z",
  external: "M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4",
  save: "M6 3h10l3 3v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v5h7V3M8 21v-7h8v7",
}

export type IconName = keyof typeof PATHS

type IconProps = { name: IconName; size?: number; className?: string }

/** Decorative: screen readers skip it, so whatever holds it needs its own text or label. */
export function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
