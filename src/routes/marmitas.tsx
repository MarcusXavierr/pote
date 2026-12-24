import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { PageIntro } from "../ui/PageIntro"
import { pageHead } from "../ui/pageHead"

export const Route = createFileRoute("/marmitas")({
  head: () =>
    pageHead({
      path: "/marmitas",
      title: m.lunchboxes_meta_title(),
      description: m.lunchboxes_meta_description(),
    }),
  component: LunchboxesPage,
})

function LunchboxesPage() {
  return <PageIntro title={m.lunchboxes_title()}>{m.lunchboxes_intro()}</PageIntro>
}
