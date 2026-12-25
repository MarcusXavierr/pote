import { type ComponentProps, useState } from "react"
import { expect, onTestFinished, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button } from "./Button"
import { Field, SearchField } from "./Field"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"

const HELP = "Um nome que você reconheça na hora de pesar."
const ERROR = "Dá um nome pra marmita."
const SHARE = "31% do dia"
const MEAL_ERROR = "Digite zero ou um número maior."

type EditableFieldProps = Omit<ComponentProps<typeof Field>, "value" | "onChange"> & {
  initial?: string
}

function EditableField({ initial = "", ...rest }: EditableFieldProps) {
  const [value, setValue] = useState(initial)
  return <Field {...rest} value={value} onChange={setValue} />
}

function EditableSearch() {
  const [search, setSearch] = useState("")
  return <SearchField label="Buscar alimento" value={search} onChange={setSearch} />
}

function NameForm() {
  const [name, setName] = useState("")
  const [showErrors, setShowErrors] = useState(false)
  return (
    <>
      <Field
        label="Nome da marmita"
        value={name}
        onChange={setName}
        help={HELP}
        error={showErrors && !name ? ERROR : undefined}
      />
      <Button variant="primary" onClick={() => setShowErrors(true)}>
        Salvar
      </Button>
    </>
  )
}

const EVERY_FIELD = (
  <>
    <EditableField label="Nome da marmita" help={HELP} />
    <EditableField label="Outro nome" error={ERROR} />
    <EditableField label="Almoço" initial="650" unit="kcal" />
    <EditableField label="Café da manhã e lanches" initial="800" unit="kcal" readOnly />
    <EditableField label="Meta diária" initial="2.100" unit="kcal" look="hero" />
    <EditableField label="Janta" initial="650" unit="kcal" layout="row" help={SHARE} />
    <EditableField label="Lanche" initial="-1" unit="kcal" layout="row" error={MEAL_ERROR} />
    <EditableField label="Ceia" unit="kcal" layout="row" placeholder="–" />
    <EditableSearch />
  </>
)

test("a field shows its error instead of its help until it is fixed", async () => {
  await render(<NameForm />)
  const name = page.getByLabelText("Nome da marmita")
  const help = page.getByText(HELP)
  const error = page.getByText(ERROR)
  await expect.element(name).toHaveAccessibleDescription(HELP)

  await page.getByRole("button", { name: "Salvar" }).click()
  await expect.element(error).toBeVisible()
  await expect.element(help).not.toBeInTheDocument()
  await expect.element(name).toHaveAttribute("aria-invalid", "true")
  await expect.element(name).toHaveAccessibleDescription(ERROR)

  await name.fill("Frango com arroz")
  await expect.element(error).not.toBeInTheDocument()
  await expect.element(name).toHaveAttribute("aria-invalid", "false")
  await expect.element(name).toHaveAccessibleDescription(HELP)
})

test("a field in a row keeps its height when the error replaces the note", async () => {
  const { rerender, container } = await render(
    <EditableField label="Almoço" initial="650" unit="kcal" layout="row" help={SHARE} />
  )
  const lunch = page.getByLabelText("Almoço")
  await expect.element(lunch).toHaveAccessibleDescription(`kcal ${SHARE}`)
  const label = page.getByText("Almoço").element().getBoundingClientRect()
  expect(label.right).toBeLessThan(lunch.element().getBoundingClientRect().left)
  const height = container.getBoundingClientRect().height

  await rerender(
    <EditableField
      label="Almoço"
      initial="650"
      unit="kcal"
      layout="row"
      help={SHARE}
      error={MEAL_ERROR}
    />
  )
  await expect.element(lunch).toHaveAccessibleDescription(`kcal ${MEAL_ERROR}`)
  await expect.element(page.getByText(SHARE)).not.toBeInTheDocument()
  expect(container.getBoundingClientRect().height).toBe(height)
})

test("only the label that is visible names the field", async () => {
  await render(
    <EditableField
      label={
        <>
          <span className="hidden">Marmita do almoço</span>
          <span>Almoço</span>
        </>
      }
      unit="kcal"
    />
  )
  await expect.element(page.getByRole("textbox")).toHaveAccessibleName("Almoço")
})

test("a number field takes separators and says its unit", async () => {
  await render(<EditableField label="Meta diária" initial="2.100" unit="kcal" look="hero" />)
  const goal = page.getByLabelText("Meta diária")
  await expect.element(goal).toHaveValue("2.100")
  await goal.fill("1.850,5")
  await expect.element(goal).toHaveValue("1.850,5")
  await expect.element(goal).toHaveAccessibleDescription("kcal")
})

test("a long number stays inside the screen", async () => {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(320, 640)
  await render(
    <>
      <EditableField label="Meta diária" unit="kcal" look="hero" />
      <EditableField label="Almoço" unit="kcal" />
      <EditableField label="Janta" unit="kcal" layout="row" help={SHARE} />
    </>
  )
  await page.getByLabelText("Meta diária").fill("1234567890123")
  await page.getByLabelText("Almoço").fill("123456789012345678901234567890")
  await page.getByLabelText("Janta").fill("123456789012345678901234567890")

  const units = page.getByText("kcal").all()
  expect(units).toHaveLength(3)
  for (const unit of units) {
    expect(unit.element().getBoundingClientRect().right).toBeLessThanOrEqual(320)
  }
})

test("a read-only field cannot be edited", async () => {
  await render(<EditableField label="Café da manhã e lanches" initial="800" unit="kcal" readOnly />)
  const field = page.getByLabelText("Café da manhã e lanches")
  field.element().focus()
  await expect.element(field).toHaveFocus()
  await userEvent.keyboard("9")
  await expect.element(field).toHaveValue("800")
})

test("the search field takes what is typed", async () => {
  await render(<EditableSearch />)
  const search = page.getByRole("searchbox", { name: "Buscar alimento" })
  await search.fill("abóbora")
  await expect.element(search).toHaveValue("abóbora")
})

test("every field is big enough to touch", async () => {
  await render(EVERY_FIELD)
  const inputs = [...page.getByRole("textbox").all(), ...page.getByRole("searchbox").all()]
  expect(inputs).toHaveLength(9)
  expectEasyToTouch(inputs)

  const frame = page.getByLabelText("Nome da marmita").element().parentElement
  expect(frame?.getBoundingClientRect().height).toBe(48)
})

test("the texts have enough contrast", async () => {
  await render(EVERY_FIELD)
  await expectEnoughContrast()
})
