import { createFileRoute } from "@tanstack/react-router"
import { PageIntro } from "../ui/PageIntro"

export const Route = createFileRoute("/metas")({
  head: () => ({
    meta: [
      { title: "Suas metas · Pote" },
      {
        name: "description",
        content:
          "Defina quantas calorias e macros quer comer no dia e veja quanto vai em cada marmita.",
      },
    ],
  }),
  component: GoalsPage,
})

function GoalsPage() {
  return (
    <PageIntro title="Suas metas">
      Diga quanto quer comer no dia. A gente sugere quanto vai em cada marmita. É uma sugestão, não
      um limite.
    </PageIntro>
  )
}
