import { useState } from "react"
import { expect, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { expectEasyToTouch, expectEnoughContrast } from "../testing"
import { GramsStepper } from "./GramsStepper"

const field = page.getByRole("textbox", { name: "Gramas de Arroz" })
const less = page.getByRole("button", { name: "Menos 5 g de Arroz" })
const more = page.getByRole("button", { name: "Mais 5 g de Arroz" })

function Stepper({ initial = 130, min = 0, max = 400 }) {
  const [grams, setGrams] = useState(initial)
  const [commits, setCommits] = useState(0)
  return (
    <>
      <GramsStepper
        name="Arroz"
        grams={grams}
        range={{ min, max }}
        onStep={(by) => setGrams(grams + by)}
        onType={(typed) => {
          setGrams(typed)
          setCommits(commits + 1)
        }}
      />
      <p>Digitado {commits} vezes</p>
    </>
  )
}

const expectCommits = (count: number) =>
  expect.element(page.getByText(/^Digitado/)).toHaveTextContent(`Digitado ${count} vezes`)

test("- and + ask for 5 g", async () => {
  await render(<Stepper />)
  await more.click()
  await expect.element(field).toHaveValue("135")
  await less.click()
  await less.click()
  await expect.element(field).toHaveValue("125")
})

test("what is typed applies on leaving the field, and not at each digit", async () => {
  await render(<Stepper />)
  await field.fill("200")
  await expectCommits(0)
  await userEvent.tab()
  await expect.element(field).toHaveValue("200")
  await expectCommits(1)
})

test("Enter applies once and keeps the focus", async () => {
  await render(<Stepper />)
  await field.fill("200")
  await userEvent.keyboard("{Enter}")
  await expectCommits(1)
  await expect.element(field).toHaveFocus()
  await userEvent.tab()
  await expectCommits(1)
})

test("a tap on the number selects it, so that typing replaces it", async () => {
  await render(<Stepper />)
  await field.click()
  await userEvent.keyboard("90{Enter}")
  await expect.element(field).toHaveValue("90")
})

test("decimals are rounded, and 0 is a number like the others", async () => {
  await render(<Stepper />)
  await field.fill("120,4")
  await userEvent.keyboard("{Enter}")
  await expect.element(field).toHaveValue("120")
  for (const zero of ["0", "-0"]) {
    await field.fill(zero)
    await userEvent.keyboard("{Enter}")
    await expect.element(field).toHaveValue("0")
  }
  await expectCommits(3)
})

for (const typed of ["", "abc", "-5", "-0,4", "2.100"]) {
  test(`"${typed}" goes back to the number that was there`, async () => {
    await render(<Stepper />)
    await field.fill(typed)
    await userEvent.tab()
    await expect.element(field).toHaveValue("130")
    await expectCommits(0)
  })
}

test("Esc goes back to the number that was there", async () => {
  await render(<Stepper />)
  await field.fill("200")
  await userEvent.keyboard("{Escape}")
  await expect.element(field).toHaveValue("130")
  await userEvent.tab()
  await expectCommits(0)
})

test("at a limit the button does nothing and keeps the focus", async () => {
  await render(<Stepper initial={5} />)
  await less.click()
  await expect.element(field).toHaveValue("0")
  await expect.element(less).toHaveAttribute("aria-disabled", "true")
  await expect.element(more).toHaveAttribute("aria-disabled", "false")
  await userEvent.keyboard("{Enter}")
  await expect.element(field).toHaveValue("0")
  await expect.element(less).toHaveFocus()
})

test("with nothing to adjust, both buttons are disabled at the number shown", async () => {
  await render(<Stepper initial={129.6} min={130} max={130} />)
  await expect.element(field).toHaveValue("130")
  await expect.element(less).toHaveAttribute("aria-disabled", "true")
  await expect.element(more).toHaveAttribute("aria-disabled", "true")
  await expectEnoughContrast()
})

test("it is big enough to touch, and the numbers of one to three digits have the same width", async () => {
  const { rerender, container } = await render(<Stepper key="3" />)
  expectEasyToTouch([field, less, more])
  for (const button of [less, more]) {
    expect(button.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
  }
  const getWidth = () => container.firstElementChild?.getBoundingClientRect().width
  const width = getWidth()
  await rerender(<Stepper key="1" initial={5} />)
  await expect.element(field).toHaveValue("5")
  expect(getWidth()).toBe(width)
  await expectEnoughContrast()
})

test("five digits are seen whole", async () => {
  await render(<Stepper initial={39996} max={39996} />)
  const input = field.element()
  expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
})
