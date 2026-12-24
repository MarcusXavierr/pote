import axe from "axe-core"
import { expect } from "vitest"
import type { Locator } from "vitest/browser"

export function expectEasyToTouch(targets: Locator[]) {
  expect(targets).not.toHaveLength(0)
  for (const target of targets) {
    expect(target.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
  }
}

/** Checks every text on the screen. */
export async function expectEnoughContrast() {
  const { violations, incomplete, passes } = await axe.run(document.body, {
    runOnly: ["color-contrast"],
  })
  expect(violations).toEqual([])
  // The texts that axe could not judge.
  expect(incomplete).toEqual([])
  // Without this, a screen where axe finds no text would pass.
  expect(passes).toHaveLength(1)
}
