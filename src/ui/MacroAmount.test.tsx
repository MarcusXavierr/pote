import { expect, test } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"
import { MacroAmount } from "./MacroAmount"
import { expectEnoughContrast } from "./testing"

test("each macro shows its letter and is read out with its whole name", async () => {
  await render(
    <button type="button">
      <MacroAmount macro="protein" grams={41.62} /> <MacroAmount macro="carbs" grams={0} />{" "}
      <MacroAmount macro="fat" grams={3.3} /> <MacroAmount macro="fiber" grams={null} />
    </button>
  )
  const line = page.getByRole("button")
  await expect
    .element(line)
    .toHaveAccessibleName("proteína 41,6 g carbo 0 g gordura 3,3 g fibra sem dado")
  for (const letter of ["P", "C", "G", "F"]) {
    await expect.element(line.getByText(letter, { exact: true })).toBeVisible()
  }
  await expectEnoughContrast()
})
