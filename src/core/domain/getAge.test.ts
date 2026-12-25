import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { type Age, getAge } from "./getAge.ts"

const NOW = new Date(2026, 11, 25, 12)

/** In the time zone of the computer, as the person sees it. */
const daysAgo = (days: number, hour = 12, minute = 0) =>
  new Date(2026, 11, 25 - days, hour, minute).toISOString()

for (const [days, age] of [
  [-3, { unit: "today" }],
  [0, { unit: "today" }],
  [1, { unit: "yesterday" }],
  [2, { unit: "days", count: 2 }],
  [6, { unit: "days", count: 6 }],
  [7, { unit: "lastWeek" }],
  [13, { unit: "lastWeek" }],
  [14, { unit: "weeks", count: 2 }],
  [20, { unit: "weeks", count: 2 }],
  [21, { unit: "weeks", count: 3 }],
  [29, { unit: "weeks", count: 4 }],
  [30, { unit: "months", count: 1 }],
  [59, { unit: "months", count: 1 }],
  [60, { unit: "months", count: 2 }],
  [364, { unit: "months", count: 12 }],
  [365, { unit: "years", count: 1 }],
  [730, { unit: "years", count: 2 }],
] as const satisfies [number, Age][]) {
  test(`${days} days ago is ${Object.values(age).join(" ")}`, () => {
    assert.deepEqual(getAge(daysAgo(days), NOW), age)
  })
}

describe("days are the ones of the calendar", () => {
  test("two minutes around midnight are yesterday", () => {
    const now = new Date(2026, 11, 25, 0, 1)
    assert.deepEqual(getAge(daysAgo(1, 23, 59), now), { unit: "yesterday" })
  })

  test("almost 24 hours in the same day are today", () => {
    const now = new Date(2026, 11, 25, 23, 59)
    assert.deepEqual(getAge(daysAgo(0, 0, 1), now), { unit: "today" })
  })

  for (const [change, now] of [
    ["23 hours", new Date("2026-03-09T12:00:00-04:00")],
    ["25 hours", new Date("2026-11-02T12:00:00-05:00")],
  ] as const) {
    test(`a day of ${change} is still one`, (context) => {
      const { TZ } = process.env
      context.after(() => {
        if (TZ === undefined) delete process.env.TZ
        else process.env.TZ = TZ
      })
      process.env.TZ = "America/New_York"
      const dayBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12)
      const twoBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 12)
      assert.deepEqual(getAge(dayBefore.toISOString(), now), { unit: "yesterday" })
      assert.deepEqual(getAge(twoBefore.toISOString(), now), { unit: "days", count: 2 })
    })
  }
})
