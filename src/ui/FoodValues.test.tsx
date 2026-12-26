import { expect, test } from "vitest"
import { render } from "vitest-browser-react"
import { FoodValues } from "./FoodValues"

const VALUES = { kcal: 361, protein: 7.05, carbs: 79.24, fat: 0.6, fiber: 4.5 }
const LONG = { kcal: 1124, protein: 27.2, carbs: 112.4, fat: 43.9, fiber: null }
const THREE = [["protein", "carbs"], ["fiber"]] as const
const FOUR = [
  ["protein", "carbs"],
  ["fat", "fiber"],
] as const

/** The number of the line where the calories and each macro are. */
async function getLines(
  width: number,
  values: typeof VALUES | typeof LONG,
  macros: typeof THREE | typeof FOUR
) {
  const { container } = await render(
    <div className="@container/pot" style={{ width: 700 }}>
      <div style={{ width }}>
        <FoodValues values={values} macros={macros} />
      </div>
    </div>
  )
  // The calories, and then each macro.
  const parts = container.querySelectorAll("[data-kcal], [class*=inline-flex]")
  expect(parts).toHaveLength(macros.flat().length + 1)
  const boxes = [...parts].map((part) => part.getBoundingClientRect())
  const { right } = container.firstElementChild?.firstElementChild?.getBoundingClientRect() ?? {
    right: 0,
  }
  for (const box of boxes) expect(box.right).toBeLessThanOrEqual(right + 0.5)
  const tops = boxes.map(({ top }) => Math.round(top))
  const lines = [...new Set(tops)].toSorted((a, b) => a - b)
  return tops.map((top) => lines.indexOf(top))
}

// The width decides, so short and long numbers of the same list have the same lines.
for (const [width, lines] of [
  [500, [0, 0, 0, 0]],
  [310, [0, 1, 1, 1]],
  [219, [0, 1, 1, 1]],
  [160, [0, 0, 1, 1]],
] as const) {
  test(`at ${width}px three macros take the lines ${lines.join(", ")}`, async () => {
    const values = { ...LONG, protein: 7.1, carbs: 78.8 }
    expect(await getLines(width, VALUES, THREE)).toEqual(lines)
    expect(await getLines(width, values, THREE)).toEqual(lines)
  })
}

for (const [width, lines] of [
  [500, [0, 0, 0, 0, 0]],
  [310, [0, 1, 1, 1, 1]],
] as const) {
  test(`at ${width}px four macros take the lines ${lines.join(", ")}`, async () => {
    expect(await getLines(width, VALUES, FOUR)).toEqual(lines)
    expect(await getLines(width, LONG, FOUR)).toEqual(lines)
  })
}

test("where only the long numbers do not fit, they break two by two", async () => {
  expect(await getLines(250, VALUES, FOUR)).toEqual([0, 1, 1, 1, 1])
  expect(await getLines(250, LONG, FOUR)).toEqual([0, 1, 1, 2, 2])
})
