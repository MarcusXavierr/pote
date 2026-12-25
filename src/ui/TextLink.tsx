import { createLink } from "@tanstack/react-router"
import type { ComponentProps } from "react"
import { m } from "../paraglide/messages.js"
import { Icon } from "./Icon"

type TextLinkProps = Omit<ComponentProps<"a">, "className"> & {
  /** For another site, so that the person keeps what they were doing. An icon shows it. */
  newTab?: boolean
}

/** A link inside a text. It takes the size of the text around it. */
export function TextLink({ children, newTab = false, ...rest }: TextLinkProps) {
  return (
    <a
      {...rest}
      {...(newTab && { target: "_blank", rel: "noopener" })}
      // On an inline element the padding makes room for the finger and not for the line.
      className="group/link text-brand-strong hover:text-brand-deep py-3.5 underline focus-visible:outline-none"
    >
      {/* The focus ring goes around the text. Around the padding it would cover what is near. */}
      <span className="group-focus-visible/link:outline-brand group-focus-visible/link:outline-2 group-focus-visible/link:outline-offset-2">
        {children}
        {newTab && (
          <>
            <Icon name="external" size={14} className="ms-1 inline align-[-0.1em]" />
            <span className="sr-only"> {m.opens_in_new_tab()}</span>
          </>
        )}
      </span>
    </a>
  )
}

/** The same link for a page of the site (`to="/metas"`). It does not reload, so the pot keeps its history. */
export const PageLink = createLink(TextLink)
