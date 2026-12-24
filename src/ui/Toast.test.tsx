import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { type Locator, page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button } from "./Button"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"
import { ToastProvider, useToast } from "./Toast"

const DELETED = "Marmita excluída."
const NOT_SAVED = "Não deu pra salvar. Tenta de novo."

const deleteButton = page.getByRole("button", { name: "Excluir" })
const failButton = page.getByRole("button", { name: "Mostrar erro" })
const neutralToast = page.getByRole("status")
const errorToast = page.getByRole("alert")
const getCloseButton = (toast: Locator) => toast.getByRole("button", { name: "Fechar" })

function ToastButtons() {
  const showToast = useToast()
  return (
    <>
      <Button variant="secondary" onClick={() => showToast({ tone: "neutral", message: DELETED })}>
        Excluir
      </Button>
      <Button variant="secondary" onClick={() => showToast({ tone: "error", message: NOT_SAVED })}>
        Mostrar erro
      </Button>
    </>
  )
}

const SCREEN = (
  <ToastProvider>
    <ToastButtons />
  </ToastProvider>
)

/** Moves the clock, then waits for React, which updates the screen after the timer runs. */
async function passTime(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  })
}

/** Shows the neutral toast without moving a fake clock, which a click does while it waits. */
async function deleteFromKeyboard() {
  deleteButton.element().focus()
  await userEvent.keyboard("{Enter}")
}

/** `expect.element` also moves a fake clock, so a toast that is late could still pass. */
async function expectClosedByNow(toast: Locator) {
  vi.useRealTimers()
  await expect.element(toast).not.toBeInTheDocument()
}

describe("as time passes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  test("an error toast stays until it is closed", async () => {
    await render(SCREEN)
    await failButton.click()
    await expect.element(errorToast).toHaveTextContent(NOT_SAVED)

    await passTime(10_000)
    await expect.element(errorToast).toBeVisible()
    await getCloseButton(errorToast).click()
    await expect.element(errorToast).not.toBeInTheDocument()
  })

  test("a neutral toast closes by itself", async () => {
    await render(SCREEN)
    // Away from the toast, which waits while the pointer is on it.
    await deleteButton.hover()
    await deleteFromKeyboard()

    await passTime(7000)
    await expect.element(neutralToast).toBeVisible()
    await expect.element(neutralToast).toHaveTextContent(DELETED)
    await passTime(1000)
    await expectClosedByNow(neutralToast)
  })

  test("a neutral toast waits while the pointer or the focus is on it", async () => {
    await render(SCREEN)
    await deleteButton.click()

    await neutralToast.hover()
    await passTime(10_000)
    await expect.element(neutralToast).toBeVisible()

    getCloseButton(neutralToast).element().focus()
    await deleteButton.hover()
    await passTime(10_000)
    await expect.element(neutralToast).toBeVisible()

    deleteButton.element().focus()
    await passTime(8000)
    await expectClosedByNow(neutralToast)
  })

  test("the same toast shown again starts its time over", async () => {
    await render(SCREEN)
    await deleteButton.hover()
    for (let times = 0; times < 2; times += 1) {
      await deleteFromKeyboard()
      await passTime(7000)
      await expect.element(neutralToast).toBeVisible()
    }
  })
})

test("a new toast replaces the current one", async () => {
  await render(SCREEN)
  await failButton.click()
  await expect.element(errorToast).toBeVisible()
  await deleteButton.click()
  await expect.element(neutralToast).toBeVisible()
  await expect.element(errorToast).not.toBeInTheDocument()
})

test("its close button is big enough to touch", async () => {
  await render(SCREEN)
  await deleteButton.click()
  await expect.element(neutralToast).toBeVisible()
  expectEasyToTouch([getCloseButton(neutralToast)])
})

for (const { tone, button, toast } of [
  { tone: "neutral", button: deleteButton, toast: neutralToast },
  { tone: "error", button: failButton, toast: errorToast },
]) {
  test(`the texts of the ${tone} toast have enough contrast`, async () => {
    await render(SCREEN)
    await button.click()
    await expect.element(toast).toBeVisible()
    await expectEnoughContrast()
  })
}
