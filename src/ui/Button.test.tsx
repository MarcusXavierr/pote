import { expect, test } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"
import { Button, IconButton } from "./Button"
import { expectEasyToTouch, expectEnoughContrast } from "./testing"

const EVERY_BUTTON = (
  <>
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
    <Button variant="raised">Ajustar pra 2100</Button>
    <Button variant="solid" icon="plus">
      Pôr no pote
    </Button>
    <Button variant="secondary" icon="undo" aria-disabled>
      Desfazer
    </Button>
    <Button variant="primary" disabled>
      Salvando
    </Button>
    <IconButton label="Fechar" icon="close" />
  </>
)

test("every button is big enough to touch", async () => {
  await render(EVERY_BUTTON)
  const buttons = page.getByRole("button").all()
  expect(buttons).toHaveLength(9)
  expectEasyToTouch(buttons)
})

test("the texts have enough contrast", async () => {
  await render(EVERY_BUTTON)
  await expectEnoughContrast()
})
