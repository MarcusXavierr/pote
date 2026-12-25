import { useState } from "react"
import { expect, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Choice } from "./Choice"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"

type Meal = "lunch" | "dinner" | "any"

const MEALS: { value: Meal; label: string }[] = [
  { value: "lunch", label: "Almoço" },
  { value: "dinner", label: "Janta" },
  { value: "any", label: "Qualquer uma" },
]

function MealChoice({ hideLegend }: { hideLegend?: boolean }) {
  const [meal, setMeal] = useState<Meal>("lunch")
  return (
    <Choice
      legend="Pra qual refeição?"
      hideLegend={hideLegend}
      name="meal"
      options={MEALS}
      value={meal}
      onChange={setMeal}
    />
  )
}

test("the arrow keys move between the choices", async () => {
  await render(<MealChoice />)
  const lunch = page.getByRole("radio", { name: "Almoço" })
  lunch.element().focus()
  await userEvent.keyboard("{ArrowRight}")
  await expect.element(page.getByRole("radio", { name: "Janta" })).toBeChecked()
  await expect.element(lunch).not.toBeChecked()
})

test("a hidden legend still names the group", async () => {
  const { container, rerender } = await render(<MealChoice />)
  const { height } = container.getBoundingClientRect()
  await rerender(<MealChoice hideLegend />)
  await expect.element(page.getByRole("group", { name: "Pra qual refeição?" })).toBeVisible()
  expect(container.getBoundingClientRect().height).toBeLessThan(height)
})

test("every choice is big enough to touch", async () => {
  await render(<MealChoice />)
  // The label is what the person touches: the radio itself is hidden.
  expectEasyToTouch(MEALS.map(({ label }) => page.getByText(label)))
})

test("the texts have enough contrast", async () => {
  await render(<MealChoice />)
  await expectEnoughContrast()
})
