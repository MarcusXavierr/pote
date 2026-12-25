import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { LunchboxesPage } from "../ui/lunchboxes/LunchboxesPage"
import { PageIntro } from "../ui/PageIntro"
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
    <>
      <PageIntro title={m.lunchboxes_title()}>{m.lunchboxes_intro()}</PageIntro>
      <div className="mt-7">
        <LunchboxesPage />
      </div>
    </>
  )
}
