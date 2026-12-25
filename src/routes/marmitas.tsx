import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { AnimationProvider } from "../ui/animation"
import { LunchboxesPage } from "../ui/lunchboxes/LunchboxesPage"
import { pageHead } from "../ui/pageHead"

export const Route = createFileRoute("/marmitas")({
  head: () =>
    pageHead({
      path: "/marmitas",
      title: m.lunchboxes_meta_title(),
      description: m.lunchboxes_meta_description(),
    }),
  component: LunchboxesRoute,
})

function LunchboxesRoute() {
  return (
    <AnimationProvider>
      <LunchboxesPage />
    </AnimationProvider>
  )
}
