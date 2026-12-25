import { expect, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { TextLink } from "./TextLink"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"

const BOTH_LINKS = (
  <p className="text-support">
    Esse endereço não existe. <TextLink href="/">Montar uma marmita</TextLink>{" "}
    <TextLink href="https://example.com/fibras" newTab>
      Ver a fonte
    </TextLink>
  </p>
)

test("a link to another site opens in a new tab and says so", async () => {
  await render(BOTH_LINKS)
  const link = page.getByRole("link", { name: "Ver a fonte (abre em outra aba)", exact: true })
  await expect.element(link).toHaveAttribute("href", "https://example.com/fibras")
  await expect.element(link).toHaveAttribute("target", "_blank")
})

test("a link inside the site stays in the same tab", async () => {
  await render(BOTH_LINKS)
  const link = page.getByRole("link", { name: "Montar uma marmita", exact: true })
  await expect.element(link).toHaveAttribute("href", "/")
  await expect.element(link).not.toHaveAttribute("target")
})

test("links are big enough to touch without making the line taller", async () => {
  const { rerender, container } = await render(BOTH_LINKS)
  expectEasyToTouch(page.getByRole("link").all())
  const height = container.getBoundingClientRect().height
  await rerender(<p className="text-support">Esse endereço não existe.</p>)
  const lines = Math.round(height / container.getBoundingClientRect().height)
  expect(height).toBe(lines * container.getBoundingClientRect().height)
})

test("the focus ring goes around the text and not around the touch area", async () => {
  await render(BOTH_LINKS)
  await userEvent.tab()
  const link = page.getByRole("link", { name: "Montar uma marmita" })
  await expect.element(link).toHaveFocus()
  const text = page.getByText("Montar uma marmita").element()
  expect(getComputedStyle(text).outlineStyle).toBe("solid")
  expect(text.getBoundingClientRect().height).toBeLessThan(30)
})

test("the texts have enough contrast", async () => {
  await render(BOTH_LINKS)
  await expectEnoughContrast()
})
