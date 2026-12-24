import { useState } from "react"
import { createRoot } from "react-dom/client"
import { formatNumber } from "../../src/core/domain/numbers"
import { overwriteGetLocale } from "../../src/paraglide/runtime.js"
import { Button, IconButton } from "../../src/ui/Button"
import { Choice } from "../../src/ui/Choice"
import { Field, SearchField } from "../../src/ui/Field"
import { ToastProvider, useToast } from "../../src/ui/Toast"
import "../../src/ui/styles/app.css"

type Meal = "lunch" | "dinner" | "any"

const MEALS: { value: Meal; label: string }[] = [
  { value: "lunch", label: "Almoço" },
  { value: "dinner", label: "Janta" },
  { value: "any", label: "Qualquer uma" },
]

function Showcase() {
  const showToast = useToast()
  const [name, setName] = useState("")
  const [lunch, setLunch] = useState("650")
  const [goal, setGoal] = useState(formatNumber(2100, "pt-BR"))
  const [search, setSearch] = useState("")
  const [meal, setMeal] = useState<Meal>("lunch")
  const [showErrors, setShowErrors] = useState(false)

  return (
    <main className="flex max-w-2xl flex-col gap-8 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="large" icon="save">
          Salvar marmita
        </Button>
        <Button variant="primary" icon="plus">
          Pôr no pote
        </Button>
        <Button variant="secondary" size="large">
          Cancelar
        </Button>
        <Button variant="tonal" icon="plus">
          Usar divisão sugerida
        </Button>
        <Button variant="primary" disabled>
          Salvando
        </Button>
        <IconButton label="Fechar" icon="close" />
      </div>

      <Field
        label="Nome da marmita"
        value={name}
        onChange={setName}
        help="Um nome que você reconheça na hora de pesar."
        error={showErrors && !name.trim() ? "Dá um nome pra marmita." : undefined}
      />
      <Field label="Almoço" value={lunch} onChange={setLunch} unit="kcal" />
      <Field label="Café da manhã e lanches" value="800" onChange={() => {}} unit="kcal" readOnly />
      <Field label="Meta diária" value={goal} onChange={setGoal} unit="kcal" look="hero" />
      <SearchField label="Buscar alimento" value={search} onChange={setSearch} />

      <Choice
        legend="Pra qual refeição?"
        name="meal"
        options={MEALS}
        value={meal}
        onChange={setMeal}
      />

      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => setShowErrors(true)}>
          Salvar
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            showToast({ tone: "error", message: "Não deu pra salvar. Tenta de novo." })
          }
        >
          Mostrar erro
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            showToast({
              tone: "neutral",
              message: "Marmita excluída.",
            })
          }
        >
          Excluir
        </Button>
      </div>
    </main>
  )
}

const root = document.querySelector("#root")
if (!root) throw new Error("index.html has no #root")

overwriteGetLocale(() => "pt-BR")
createRoot(root).render(
  <ToastProvider>
    <Showcase />
  </ToastProvider>
)
