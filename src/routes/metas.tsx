import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { GoalsPage } from "../ui/goals/GoalsPage"
import { PageIntro } from "../ui/PageIntro"
import { pageHead } from "../ui/pageHead"

export const Route = createFileRoute("/metas")({
  head: () =>
    pageHead({
      path: "/metas",
      title: m.goals_meta_title(),
      description: m.goals_meta_description(),
    }),
  component: GoalsRoute,
})

function GoalsRoute() {
  return (
    <>
      <PageIntro title={m.goals_title()}>{m.goals_intro()}</PageIntro>
      <div className="mt-7">
        <GoalsPage />
      </div>
    </>
  )
}
