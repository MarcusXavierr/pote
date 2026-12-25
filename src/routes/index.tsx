import { createFileRoute } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"
import { AnimationProvider } from "../ui/animation"
import { FoodSearch } from "../ui/foods/FoodSearch"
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
  return (
    <AnimationProvider>
      <PageIntro title={m.builder_title()}>{m.builder_intro()}</PageIntro>
      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
        <FoodSearch />
      </div>
    </AnimationProvider>
  )
}
