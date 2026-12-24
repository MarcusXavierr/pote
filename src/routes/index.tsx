import { createFileRoute } from "@tanstack/react-router"
import { PageIntro } from "../ui/PageIntro"

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pote · Monte sua marmita e veja as calorias" },
      {
        name: "description",
        content:
          "Monte sua marmita escolhendo os ingredientes e as gramas, e veja calorias, proteína, carboidrato, gordura e fibra.",
      },
    ],
  }),
  component: BuilderPage,
})

function BuilderPage() {
  return (
    <PageIntro title="Seu pote de hoje">
      Escolha os ingredientes e as gramas pra ver as calorias e os macros da marmita.
    </PageIntro>
  )
}
