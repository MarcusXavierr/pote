import assert from "node:assert/strict"
import { test } from "node:test"
import { formatNumber, parseNumber } from "./numbers.ts"

test("Portuguese numbers use a comma for decimals and nothing for thousands", () => {
  assert.equal(formatNumber(2100, "pt-BR"), "2100")
  assert.equal(formatNumber(41.6, "pt-BR", 1), "41,6")
})

test("English numbers use a dot for decimals and nothing for thousands", () => {
  assert.equal(formatNumber(2100, "en"), "2100")
  assert.equal(formatNumber(41.6, "en", 1), "41.6")
})

test("a number is rounded to the decimals asked for, with no trailing zeros", () => {
  assert.equal(formatNumber(41.66, "pt-BR", 1), "41,7")
  assert.equal(formatNumber(41, "pt-BR", 1), "41")
  assert.equal(formatNumber(41.6, "pt-BR"), "42")
})

for (const [text, value] of [
  ["2100", 2100],
  [" 2100 ", 2100],
  ["41,6", 41.6],
  ["1234,5", 1234.5],
  ["-5", -5],
  ["0,5", 0.5],
] as const) {
  test(`"${text}" typed in Portuguese is ${value}`, () => {
    assert.equal(parseNumber(text, "pt-BR"), value)
  })
}

for (const [text, value] of [
  ["2100", 2100],
  ["2.100", 2.1],
  ["41.6", 41.6],
  ["1234.5", 1234.5],
] as const) {
  test(`"${text}" typed in English is ${value}`, () => {
    assert.equal(parseNumber(text, "en"), value)
  })
}

for (const [text, locale] of [
  ["41.6", "pt-BR"],
  ["2.100", "pt-BR"],
  ["1.234,5", "pt-BR"],
  ["1.000.000", "pt-BR"],
  ["", "pt-BR"],
  ["abc", "pt-BR"],
  [",5", "pt-BR"],
  ["5,", "pt-BR"],
  ["41,6", "en"],
  ["2,100", "en"],
  ["416a", "en"],
  ["4x6", "en"],
] as const) {
  test(`"${text}" is not a number in ${locale}`, () => {
    assert.equal(parseNumber(text, locale), undefined)
  })
}
