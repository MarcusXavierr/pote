import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { PageIntro } from "../ui/PageIntro"
import { pageHead } from "../ui/pageHead"

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      path: "/",
      title: m.builder_meta_title(),
      description: m.builder_meta_description(),
    }),
  component: BuilderPage,
})

function BuilderPage() {
  return <PageIntro title={m.builder_title()}>{m.builder_intro()}</PageIntro>
}
