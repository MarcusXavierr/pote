import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { type Block, layoutPot } from "./potLayout.ts"

const TOLERANCE = 1e-9
const PDF_POT = [195, 130, 105, 60, 25]

const isNear = (a: number, b: number) => Math.abs(a - b) < TOLERANCE
const getRight = ({ left, width }: Block) => left + width
const getBottom = ({ top, height }: Block) => top + height
const getArea = ({ width, height }: Block) => width * height
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

const overlap = (a: Block, b: Block) =>
  a.left < getRight(b) - TOLERANCE &&
  b.left < getRight(a) - TOLERANCE &&
  a.top < getBottom(b) - TOLERANCE &&
  b.top < getBottom(a) - TOLERANCE

/** The blocks of foods that all have one. */
function layoutAll(grams: readonly number[]): Block[] {
  const blocks = layoutPot(grams).filter((block) => block !== undefined)
  assert.equal(blocks.length, grams.length)
  return blocks
}

/** Inside the tray, with no overlap, and with areas that add up to it, so there is no hole either. */
function assertFills(blocks: Block[]) {
  for (const block of blocks) {
    assert.ok(block.left >= 0 && block.top >= 0)
    assert.ok(getRight(block) <= 1 + TOLERANCE && getBottom(block) <= 1 + TOLERANCE)
  }
  for (const [index, block] of blocks.entries()) {
    assert.ok(!blocks.slice(index + 1).some((other) => overlap(block, other)))
  }
  assert.ok(isNear(sum(blocks.map(getArea)), 1))
}

/** The grams of the left column, and then of each row on the right, from top to bottom and left to right. */
function arrange(grams: readonly number[]) {
  const placed = layoutAll(grams)
    .map((block, index) => ({ block, weight: grams[index] }))
    .toSorted((a, b) => a.block.top - b.block.top || a.block.left - b.block.left)
  const isLeft = ({ block }: (typeof placed)[number]) => block.left === 0
  const right = placed.filter((food) => !isLeft(food))
  const tops = [...new Set(right.map(({ block }) => block.top))]
  return {
    left: placed.filter(isLeft).map(({ weight }) => weight),
    rows: tops.map((top) =>
      right.filter(({ block }) => block.top === top).map(({ weight }) => weight)
    ),
  }
}

describe("layoutPot", () => {
  for (const grams of [
    [100],
    [353, 125],
    [195, 130, 105, 60, 40],
    [40, 60, 105, 130, 195],
    [300, 200, 150, 120, 100, 80, 80, 60, 50, 45, 40, 40],
  ]) {
    test(`gives ${grams.length} foods the area of their weight: ${grams.join(", ")}`, () => {
      const blocks = layoutAll(grams)
      assertFills(blocks)
      for (const [index, block] of blocks.entries()) {
        assert.ok(isNear(getArea(block), (grams[index] ?? 0) / sum(grams)))
      }
    })
  }

  for (const grams of [
    [1000, 5],
    [400, 350, 250, 5],
    [900, 1, 1, 1, 1],
    [900, 80, 1, 1, 1, 1, 1],
    [320, 80, 80, 4, 2],
    [158, 99, 88, 80, 80, 10],
    [300, 200, 150, 120, 100, 80, 80, 40, 30, 15, 10, 10],
  ]) {
    test(`leaves no block too small to see: ${grams.join(", ")}`, () => {
      const blocks = layoutAll(grams)
      assertFills(blocks)
      for (const { width, height } of blocks) {
        assert.ok(Math.min(width, height) >= 0.1 - TOLERANCE)
      }
    })
  }

  test("puts the heaviest on the left and the others in rows, as in the design", () => {
    assert.deepEqual(arrange(PDF_POT), { left: [195], rows: [[130], [105], [60, 25]] })
  })

  test("answers in the order it received", () => {
    const blocks = layoutAll(PDF_POT)
    const reversed = layoutAll(PDF_POT.toReversed())
    assert.deepEqual(reversed, blocks.toReversed())
  })

  test("stacks foods on the left until they have a quarter of the weight", () => {
    const { left, rows } = arrange(Array.from({ length: 12 }, () => 50))
    assert.equal(left.length, 3)
    assert.deepEqual(
      rows.map((row) => row.length),
      [3, 2, 2, 2]
    )
  })

  test("closes a row with four foods, and the ones left at the top join the first row", () => {
    const { left, rows } = arrange(Array.from({ length: 30 }, () => 20))
    assert.equal(left.length, 8)
    assert.deepEqual(
      rows.map((row) => row.length),
      [6, 4, 4, 4, 4]
    )
    assertFills(layoutAll(Array.from({ length: 30 }, () => 20)))
  })

  test("a fifth of the weight on the right is enough for a row", () => {
    const { rows } = arrange([100, 40, 30, 10, 10, 10])
    assert.deepEqual(rows, [[40], [30, 10], [10, 10]])
  })

  test("a light food takes its extra size from its neighbors in proportion", () => {
    const [, , , carrot, oil] = layoutAll([158, 99, 88, 80, 10])
    assert.ok(carrot && oil)
    assert.equal(carrot.top, oil.top)
    assert.ok(isNear(oil.width, 0.1))
    const [, first, second, light] = layoutAll([320, 80, 60, 4])
    assert.ok(first && second && light)
    assert.ok(isNear(light.height, 0.1))
    assert.ok(isNear(first.height / second.height, 80 / 60))
  })

  test("very light foods get a row of their own instead of squeezing a heavy one", () => {
    assert.deepEqual(arrange([320, 80, 80, 4, 2]), { left: [320], rows: [[80], [80], [4, 2]] })
  })

  test("a food joins light ones that take up to a quarter of the row, or that need no extra size", () => {
    assert.deepEqual(arrange([60, 36, 4]).rows, [[36, 4]])
    assert.deepEqual(arrange([160, 110, 30, 10, 10]).rows, [[110], [30, 10, 10]])
  })

  test("equal foods keep the order they came in", () => {
    const [first, second, third] = layoutAll([100, 100, 100])
    assert.ok(first && second && third)
    assert.equal(first.left, 0)
    assert.ok(second.left > 0)
    assert.ok(second.top < third.top)
  })

  test("only what rounds to 0 g has no block", () => {
    const [chicken, nothing, half] = layoutPot([400, 0.4, 0.5])
    assert.ok(chicken && half)
    assert.equal(nothing, undefined)
    assert.deepEqual(layoutPot([0, 352, 0]), [
      undefined,
      { left: 0, top: 0, width: 1, height: 1 },
      undefined,
    ])
  })

  test("follows the grams that the person sees, and not the exact ones", () => {
    assert.deepEqual(layoutPot([99.6, 50.4]), layoutPot([100, 50]))
  })

  test("more rows than fit get equal heights", () => {
    const [heaviest, ...others] = layoutAll([900, ...Array.from({ length: 12 }, () => 1)])
    assert.ok(heaviest)
    assertFills([heaviest, ...others])
    // The one left at the top joined the first row.
    for (const { height } of others) assert.ok(isNear(height, 1 / 11))
  })

  test("an empty pot has no blocks", () => {
    assert.deepEqual(layoutPot([]), [])
  })
})
