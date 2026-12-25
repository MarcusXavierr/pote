import type { ComponentProps } from "react"
import { Icon, type IconName } from "./Icon"

const VARIANTS = {
  primary: "bg-brand-strong text-surface shadow-primary hover:bg-brand-deep",
  // The green of the primary, for an action that many foods repeat.
  solid: "bg-brand-strong text-surface hover:bg-brand-deep",
  secondary: "bg-surface-sunken text-ink hover:bg-line",
  // For a button on a surface that has the color of the other two.
  raised: "bg-surface text-ink shadow-sm hover:bg-line",
  tonal: "bg-surface-sunken text-brand-strong hover:bg-brand-tint",
  // On a box of `brand-tint`, for what is only a suggestion. The edge is what shows that it is a button.
  outline: "bg-surface text-brand-strong inset-ring-[1.5px] inset-ring-brand hover:bg-brand-ring",
  tint: "bg-brand-tint text-brand-strong hover:bg-brand-ring",
  // For what a line repeats and should not call attention.
  quiet: "text-ink-muted hover:bg-surface-sunken",
}

const SIZES = {
  normal: "min-h-11 gap-1.5 px-[18px] text-label",
  // Drawn with 36px. The finger still has 44, because the area around it, which nobody sees, takes the tap too.
  small:
    "relative min-h-9 gap-1 px-3 text-micro font-extrabold before:absolute before:inset-x-0 before:-inset-y-1",
  large: "min-h-13 gap-2 px-[26px] text-body font-extrabold",
  // A circle with only the icon. Where the text shows too, `className` gives it the padding of `normal`.
  icon: "min-h-11 min-w-11 gap-1.5 text-label",
}

type ButtonProps = ComponentProps<"button"> & {
  /** One primary button per screen. */
  variant: keyof typeof VARIANTS
  size?: keyof typeof SIZES
  icon?: IconName
}

/** `className` is only for the button's place on the screen, such as its width or margin. */
export function Button({
  variant,
  size = "normal",
  icon,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`disabled:bg-surface-sunken disabled:text-ink-muted inline-flex items-center justify-center rounded-full whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:shadow-none aria-disabled:bg-surface-sunken aria-disabled:text-ink-muted aria-disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> & {
  /** What the button does, for people who cannot see the icon. */
  label: string
  icon: IconName
}

export function IconButton({ label, icon, className = "", ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      className={`bg-surface-sunken text-ink hover:bg-line inline-flex size-11 items-center justify-center rounded-full transition-colors ${className}`}
    >
      <Icon name={icon} />
    </button>
  )
}
