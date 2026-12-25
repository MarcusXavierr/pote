/**
 * The place of a block in the tray, in fractions from the top left corner. It includes half of the gap around
 * the block.
 */
export type Block = { left: number; top: number; width: number; height: number }

type Weighed = { index: number; weight: number }

/** The heaviest foods stack on the left until they have this part of the weight. Usually it is one food. */
const MIN_LEFT_SHARE = 0.25
/** A row is full with this part of the weight of all the rows, or with this many foods. */
const MIN_ROW_SHARE = 0.2
const MAX_FOODS_IN_ROW = 4
/** The smallest side of a block, so that a very light food can still be seen. */
const MIN_SIDE = 0.1
/** How much of a row the foods with the smallest side can take from a heavier one. */
const MAX_ENLARGED_SHARE = 0.25

/**
 * One place for each weight, in the same order, and undefined for what rounds to 0 g. The blocks fill the tray,
 * and their areas follow the rounded grams, except that a very light food gets the smallest side that can be seen.
 */
export function layoutPot(grams: readonly number[]): readonly (Block | undefined)[] {
  const foods = grams
    .map((exact, index) => ({ index, weight: Math.round(exact) }))
    .filter(({ weight }) => weight !== 0)
    .toSorted((a, b) => b.weight - a.weight)

  const left = takeLeft(foods)
  const right = foods.slice(left.length)
  const rightShare = getWeight(right) / getWeight(foods)
  const rows = splitIntoRows(right, rightShare)
  const mostInRow = Math.max(0, ...rows.map((row) => row.length))
  const rightWidth = Math.max(rightShare, mostInRow * MIN_SIDE)

  const blocks = new Map([
    ...placeRows(
      left.map((food) => [food]),
      { left: 0, width: 1 - rightWidth }
    ),
    ...placeRows(rows, { left: 1 - rightWidth, width: rightWidth }),
  ])
  return grams.map((_, index) => blocks.get(index))
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const getWeight = (foods: readonly Weighed[]) => sum(foods.map(({ weight }) => weight))

function takeLeft(foods: readonly Weighed[]): readonly Weighed[] {
  const enough = getWeight(foods) * MIN_LEFT_SHARE
  const count = foods.findIndex((_, index) => getWeight(foods.slice(0, index + 1)) >= enough) + 1
  return foods.slice(0, count)
}

/** From top to bottom. They are built from the lightest food up, so that the light ones share a row. */
function splitIntoRows(foods: readonly Weighed[], width: number): Weighed[][] {
  const enough = getWeight(foods) * MIN_ROW_SHARE
  const isFull = (row: Weighed[]) => getWeight(row) >= enough || row.length === MAX_FOODS_IN_ROW

  const rows: Weighed[][] = []
  for (const food of foods.toReversed()) {
    const [top] = rows
    if (!top || isFull(top) || wouldSqueeze(food, top, width)) rows.unshift([food])
    else top.unshift(food)
  }

  // A row alone is always full.
  const [top = [], next = [], ...rest] = rows
  return isFull(top) ? rows : [[...top, ...next], ...rest]
}

/** Whether the foods of the row are so light that enlarging them would take too much from this one. */
function wouldSqueeze(food: Weighed, row: readonly Weighed[], width: number): boolean {
  const total = getWeight(row) + food.weight
  const enlarged = row.filter(({ weight }) => (weight / total) * width < MIN_SIDE)
  return enlarged.length * MIN_SIDE > width * MAX_ENLARGED_SHARE
}

function placeRows(
  rows: readonly (readonly Weighed[])[],
  { left, width }: Pick<Block, "left" | "width">
): [index: number, block: Block][] {
  const heights = divide(rows.map(getWeight), MIN_SIDE)
  return rows.flatMap((row, rowIndex) => {
    const widths = divide(
      row.map(({ weight }) => weight),
      MIN_SIDE / width
    )
    return row.map(({ index }, column): [number, Block] => [
      index,
      {
        left: left + sum(widths.slice(0, column)) * width,
        top: sum(heights.slice(0, rowIndex)),
        width: (widths[column] ?? 0) * width,
        height: heights[rowIndex] ?? 0,
      },
    ])
  })
}

/** Divides 1 by weight, with no part below `min`. When the minimums do not fit, the parts are equal. */
function divide(weights: readonly number[], min: number): number[] {
  const smallest = Math.min(min, 1 / weights.length)
  const parts = [...weights]
  let room = 1
  let rest = sum(weights)
  // The lightest go first, so that the others share what is left after the ones that got more than their weight.
  for (const [index, weight] of [...weights.entries()].toSorted(([, a], [, b]) => a - b)) {
    const part = Math.max((weight * room) / rest, smallest)
    parts[index] = part
    room -= part
    rest -= weight
  }
  return parts
}
