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
const KCAL = "640 kcal · 30%"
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
    <EditableField label="Meta diária" initial="2100" unit="kcal" look="hero" />
    <EditableField label="Calorias do pote" initial="650" unit="kcal" look="heroOnBuilder" />
    <EditableField label="Janta" initial="650" unit="kcal" layout="row" help={SHARE} />
    <EditableField label="Lanche" initial="-1" unit="kcal" layout="row" error={MEAL_ERROR} />
    <EditableField label="Ceia" unit="kcal" layout="row" placeholder="–" />
    <EditableField label="Proteína" initial="160" unit="g" layout="block" help={KCAL} />
    <EditableField label="Gordura" initial="-1" unit="g" layout="block" error={MEAL_ERROR} />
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

test("a block is a row on a phone and a column on a computer, with the same height on error", async () => {
  const { rerender, container } = await render(
    <EditableField label="Proteína" initial="160" unit="g" layout="block" help={KCAL} />
  )
  const protein = page.getByLabelText("Proteína")
  const label = page.getByText("Proteína").element().getBoundingClientRect()
  const input = protein.element().getBoundingClientRect()
  const { height, width } = container.getBoundingClientRect()
  if (window.innerWidth < 1024) {
    expect(label.right).toBeLessThan(input.left)
  } else {
    expect(label.bottom).toBeLessThan(input.top)
    const box = protein.element().parentElement?.getBoundingClientRect()
    expect(box?.width).toBe(width)
    // The number fills the box, so a tap anywhere in it focuses the field.
    expect(input.width).toBeGreaterThan(width * 0.9)
  }

  await rerender(
    <EditableField label="Proteína" initial="160" unit="g" layout="block" error={MEAL_ERROR} />
  )
  await expect.element(protein).toHaveAccessibleDescription(`g ${MEAL_ERROR}`)
  expect(container.getBoundingClientRect().height).toBe(height)
})

test("on a small phone, a long number and a long help do not make the error change the height", async () => {
  const { innerWidth, innerHeight } = window
  onTestFinished(() => page.viewport(innerWidth, innerHeight))
  await page.viewport(248, 640)
  const cases = [
    { layout: "row", unit: "kcal", initial: "-100000", help: SHARE },
    { layout: "block", unit: "g", initial: "-100000", help: KCAL },
    {
      layout: "rowWithLongHelp",
      unit: "g",
      initial: "-100000",
      help: "Does not count toward the calories of the day.",
    },
  ] as const
  for (const props of cases) {
    const { rerender, container, unmount } = await render(
      <EditableField label="Fibras" {...props} />
    )
    const height = container.getBoundingClientRect().height
    await rerender(<EditableField label="Fibras" {...props} error={MEAL_ERROR} />)
    await expect
      .element(page.getByLabelText("Fibras"))
      .toHaveAccessibleDescription(`${props.unit} ${MEAL_ERROR}`)
    expect(container.getBoundingClientRect().height).toBe(height)
    await unmount()
  }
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

test("a number field takes decimals and says its unit", async () => {
  await render(<EditableField label="Meta diária" initial="2100" unit="kcal" look="hero" />)
  const goal = page.getByLabelText("Meta diária")
  await expect.element(goal).toHaveValue("2100")
  await goal.fill("1850,5")
  await expect.element(goal).toHaveValue("1850,5")
  await expect.element(goal).toHaveAccessibleDescription("kcal")
})

test("the number of the builder is larger on a computer", async () => {
  await render(
    <EditableField label="Calorias do pote" initial="650" unit="kcal" look="heroOnBuilder" />
  )
  const { fontSize } = getComputedStyle(page.getByLabelText("Calorias do pote").element())
  expect(fontSize).toBe(window.innerWidth < 1024 ? "64px" : "72px")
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
      <EditableField label="Proteína" unit="kcal" layout="block" help={KCAL} />
    </>
  )
  await page.getByLabelText("Meta diária").fill("1234567890123")
  await page.getByLabelText("Almoço").fill("123456789012345678901234567890")
  await page.getByLabelText("Janta").fill("123456789012345678901234567890")
  await page.getByLabelText("Proteína").fill("123456789012345678901234567890")

  const units = page.getByText("kcal", { exact: true }).all()
  expect(units).toHaveLength(4)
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

test("the search field can be cleared, and keeps the focus to type again", async () => {
  await render(<EditableSearch />)
  const search = page.getByRole("searchbox", { name: "Buscar alimento" })
  const clear = page.getByRole("button", { name: "Limpar busca" })
  await expect.element(clear).not.toBeInTheDocument()

  await search.fill("abóbora")
  expectEasyToTouch([clear])
  await clear.click()
  await expect.element(search).toHaveValue("")
  await expect.element(search).toHaveFocus()
  await expect.element(clear).not.toBeInTheDocument()
})

test("every field is big enough to touch", async () => {
  await render(EVERY_FIELD)
  const inputs = [...page.getByRole("textbox").all(), ...page.getByRole("searchbox").all()]
  expect(inputs).toHaveLength(12)
  expectEasyToTouch(inputs)

  const frame = page.getByLabelText("Nome da marmita").element().parentElement
  expect(frame?.getBoundingClientRect().height).toBe(48)
})

test("the texts have enough contrast", async () => {
  await render(EVERY_FIELD)
  await expectEnoughContrast()
})

for (const look of ["hero", "heroOnBuilder"] as const) {
  test(`the last digit of a ${look} number is not cut`, async () => {
    await render(<EditableField label="Calorias" initial="2100" unit="kcal" look={look} />)
    const input = page.getByRole("textbox").element()
    const { fontFamily, fontSize, fontWeight, width } = getComputedStyle(input)
    // The digits without the negative spacing between them, which is what they need after the last one.
    const digit = document.createElement("canvas").getContext("2d")
    if (!digit) throw new Error("no canvas")
    digit.font = `${fontWeight} ${fontSize} ${fontFamily}`
    expect(Number.parseFloat(width)).toBeGreaterThanOrEqual(
      Math.floor(digit.measureText("2100").width)
    )
  })
}
