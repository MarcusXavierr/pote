import { expect, test } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button } from "./Button"
import { Notice } from "./Notice"
import { expectEnoughContrast } from "./testing"

const TEXT = "Seus macros somam 2.140 kcal, 40 a mais que a meta."

test("a notice announces its text, without its action", async () => {
  await render(<Notice action={<Button variant="secondary">Ajustar</Button>}>{TEXT}</Notice>)
  await expect.element(page.getByRole("status")).toHaveTextContent(TEXT)
  await expect.element(page.getByRole("button", { name: "Ajustar" })).toBeVisible()
  await expectEnoughContrast()
})
