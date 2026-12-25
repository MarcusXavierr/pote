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
  // In the middle of a transition the colors are not the ones people read.
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
  const { violations, incomplete, passes } = await axe.run(document.body, {
    runOnly: ["color-contrast"],
  })
  expect(violations).toEqual([])
  // The texts that axe could not judge.
  expect(incomplete).toEqual([])
  // Without this, a screen where axe finds no text would pass.
  expect(passes).toHaveLength(1)
}

/** A read or a save that ends only when the test says so. */
export function createSlow<T>() {
  const listeners: ((value: T) => void)[] = []
  return {
    promise: new Promise<T>((resolve) => {
      listeners.push(resolve)
    }),
    finish: (value: T) => {
      for (const listener of listeners) listener(value)
    },
  }
}
