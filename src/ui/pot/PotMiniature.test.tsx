import { expect, test } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"
import { PotMiniature } from "./PotMiniature"

// The pot of the design.
const FOODS = [
  { id: "chicken", swatch: "chicken", grams: 130 },
  { id: "rice", swatch: "rice", grams: 195 },
  { id: "bean", swatch: "bean", grams: 105 },
  { id: "greens", swatch: "greens", grams: 60 },
  { id: "carrot", swatch: "carrot", grams: 25 },
]

const SIZES = {
  "the dialog on desktop": "w-40 h-27",
  "the dialog on mobile": "w-30 h-21",
  "a card on desktop": "w-80 h-31",
  "a card on mobile": "w-23 h-21",
}

/** The drawing without `AnimationProvider`, as the pages that only show it. */
async function draw(className: string, foods = FOODS) {
  await render(
    <div data-testid="drawing">
      <PotMiniature foods={foods} className={className} />
    </div>
  )
  const tray = page.getByTestId("drawing").element().firstElementChild
  if (!tray) throw new Error("There is no drawing")
  const blocks = [...tray.querySelectorAll<HTMLElement>("[style*='--food-']")]
  return { tray, blocks: blocks.map((block) => block.getBoundingClientRect()) }
}

for (const [place, className] of Object.entries(SIZES)) {
  test(`has the arrangement of the design at the size of ${place}`, async () => {
    const { tray, blocks } = await draw(className)
    const [chicken, rice, bean, greens, carrot] = blocks
    if (!chicken || !rice || !bean || !greens || !carrot) throw new Error("There are 5 blocks")

    const box = tray.getBoundingClientRect()
    for (const block of blocks) {
      expect(block.left).toBeGreaterThan(box.left)
      expect(block.top).toBeGreaterThan(box.top)
      expect(block.right).toBeLessThan(box.right)
      expect(block.bottom).toBeLessThan(box.bottom)
      expect(Math.min(block.width, block.height)).toBeGreaterThan(4)
    }
    // The rice on the left, and the others in rows, with the two lightest in the last one.
    expect(rice.height).toBeCloseTo(carrot.bottom - chicken.top, 0)
    expect(chicken.left - rice.right).toBeCloseTo(4, 0)
    expect(bean.top - chicken.bottom).toBeCloseTo(4, 0)
    expect(greens.top - bean.bottom).toBeCloseTo(4, 0)
    expect(carrot.left - greens.right).toBeCloseTo(4, 0)
    expect(carrot.top).toBeCloseTo(greens.top, 0)
  })
}

test("is only a picture: no text, and hidden from screen readers", async () => {
  const { tray } = await draw("size-20")
  expect(tray.textContent).toBe("")
  expect(tray.getAttribute("aria-hidden")).toBe("true")
})

test("a food at 0 g has no block", async () => {
  const { blocks } = await draw("size-20", [
    { id: "rice", swatch: "rice", grams: 200 },
    { id: "bean", swatch: "bean", grams: 0.4 },
  ])
  expect(blocks).toHaveLength(1)
})
