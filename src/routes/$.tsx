import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { locales } from "../paraglide/runtime.js"
import { NotFound } from "../ui/NotFound"

// Catches every unknown URL. 404.html is prerendered from this route.
export const Route = createFileRoute("/$")({
  head: () => {
    const titles = locales.map((locale) => m.not_found_title({}, { locale }))
    return {
      meta: [{ title: `${titles.join(" / ")} · Pote` }, { name: "robots", content: "noindex" }],
    }
  },
  component: NotFound,
})
