import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page, test } from "@playwright/test"
import { getBox } from "./screens"

test.use({ baseURL: "http://localhost:4174" })

const HELP = "Um nome que você reconheça na hora de pesar."
const ERROR = "Dá um nome pra marmita."

const getButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true })
const open = (page: Page) => page.goto("/e2e/components/index.html")

test("a field shows its error instead of its help until it is fixed", async ({ page }) => {
  await open(page)
  const name = page.getByLabel("Nome da marmita")
  await expect(name).toHaveAccessibleDescription(HELP)

  await getButton(page, "Salvar").click()
  await expect(page.getByText(ERROR)).toBeVisible()
  await expect(page.getByText(HELP)).toBeHidden()
  await expect(name).toHaveAttribute("aria-invalid", "true")
  await expect(name).toHaveAccessibleDescription(ERROR)

  await name.fill("Frango com arroz")
  await expect(page.getByText(ERROR)).toBeHidden()
  await expect(name).toHaveAttribute("aria-invalid", "false")
  await expect(name).toHaveAccessibleDescription(HELP)
})

test("a number field takes separators and says its unit", async ({ page }) => {
  await open(page)
  const goal = page.getByLabel("Meta diária")
  await expect(goal).toHaveValue("2.100")
  await goal.fill("1.850,5")
  await expect(goal).toHaveValue("1.850,5")
  await expect(goal).toHaveAccessibleDescription("kcal")
})

test("a long number stays inside the screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page)
  await page.getByLabel("Meta diária").fill("1234567890123")
  await page.getByRole("textbox", { name: "Almoço" }).fill("123456789012345678901234567890")
  for (const unit of await page.getByText("kcal", { exact: true }).all()) {
    const { x, width } = await getBox(unit)
    expect(x + width).toBeLessThanOrEqual(320)
  }
})

test("a read-only field cannot be edited", async ({ page }) => {
  await open(page)
  const rest = page.getByLabel("Café da manhã e lanches")
  await rest.focus()
  await page.keyboard.type("9")
  await expect(rest).toHaveValue("800")
})

test("the search field takes what is typed", async ({ page }) => {
  await open(page)
  const search = page.getByRole("searchbox", { name: "Buscar alimento" })
  await search.fill("abóbora")
  await expect(search).toHaveValue("abóbora")
})

test("the arrow keys move between the choices", async ({ page }) => {
  await open(page)
  await page.getByRole("radio", { name: "Almoço" }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("radio", { name: "Janta" })).toBeChecked()
  await expect(page.getByRole("radio", { name: "Almoço" })).not.toBeChecked()
})

test("an error toast stays until it is closed", async ({ page }) => {
  await page.clock.install()
  await open(page)
  await getButton(page, "Mostrar erro").click()
  const toast = page.getByRole("alert")
  await expect(toast).toHaveText("Não deu pra salvar. Tenta de novo.")

  await page.mouse.move(0, 0)
  await page.clock.fastForward(10_000)
  await expect(toast).toBeVisible()
  await toast.getByRole("button", { name: "Fechar" }).click()
  await expect(toast).toBeHidden()
})

test("a neutral toast closes by itself", async ({ page }) => {
  await page.clock.install({ time: 0 })
  await open(page)
  // Otherwise the clock also runs by itself, and a longer wait would pass too.
  await page.clock.pauseAt(60_000)
  await getButton(page, "Excluir").click()
  const toast = page.getByRole("status")
  await expect(toast).toContainText("Marmita excluída.")

  await page.mouse.move(0, 0)
  await page.clock.fastForward(7000)
  await expect(toast).toBeVisible()
  await page.clock.fastForward(1000)
  await expect(toast).toBeHidden()
})

test("a neutral toast waits while the pointer or the focus is on it", async ({ page }) => {
  await page.clock.install()
  await open(page)
  await getButton(page, "Excluir").click()
  const toast = page.getByRole("status")

  await toast.hover()
  await page.clock.fastForward(10_000)
  await expect(toast).toBeVisible()

  await toast.getByRole("button", { name: "Fechar" }).focus()
  await page.mouse.move(0, 0)
  await page.clock.fastForward(10_000)
  await expect(toast).toBeVisible()

  await getButton(page, "Excluir").focus()
  await page.clock.fastForward(8000)
  await expect(toast).toBeHidden()
})

test("the same toast shown again starts its time over", async ({ page }) => {
  await page.clock.install()
  await open(page)
  for (let times = 0; times < 2; times += 1) {
    await getButton(page, "Excluir").click()
    await page.mouse.move(0, 0)
    await page.clock.fastForward(7000)
    await expect(page.getByRole("status")).toBeVisible()
  }
})

test("a new toast replaces the current one", async ({ page }) => {
  await open(page)
  await getButton(page, "Mostrar erro").click()
  await getButton(page, "Excluir").click()
  await expect(page.getByRole("status")).toBeVisible()
  await expect(page.getByRole("alert")).toBeHidden()
})

test("everything is big enough to touch", async ({ page }) => {
  await open(page)
  await getButton(page, "Excluir").click()

  const buttons = await page.getByRole("button").all()
  const pills = await page.getByRole("group").locator("label").all()
  const inputs = await page.getByRole("textbox").or(page.getByRole("searchbox")).all()
  expect(buttons.length).toBeGreaterThan(0)
  expect(pills).toHaveLength(3)
  expect(inputs).toHaveLength(5)
  for (const target of [...buttons, ...pills, ...inputs]) {
    expect((await getBox(target)).height).toBeGreaterThanOrEqual(44)
  }

  const nameBox = page.getByLabel("Nome da marmita").locator("..")
  expect((await getBox(nameBox)).height).toBe(48)
})

for (const button of ["Mostrar erro", "Excluir"]) {
  test(`the texts have enough contrast after "${button}"`, async ({ page }) => {
    await open(page)
    await getButton(page, "Salvar").click()
    await expect(page.getByText(ERROR)).toBeVisible()
    await getButton(page, button).click()
    await expect(page.getByRole(button === "Excluir" ? "status" : "alert")).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()
    expect(violations).toEqual([])
  })
}
