import { createFileRoute } from "@tanstack/react-router"
import { PageIntro } from "../ui/PageIntro"

export const Route = createFileRoute("/marmitas")({
  head: () => ({
    meta: [
      { title: "Minhas marmitas · Pote" },
      {
        name: "description",
        content: "As marmitas que você salvou, prontas pra usar de novo e ajustar as gramas.",
      },
    ],
  }),
  component: LunchboxesPage,
})

function LunchboxesPage() {
  return <PageIntro title="Minhas marmitas">As marmitas que você salvar aparecem aqui.</PageIntro>
}
