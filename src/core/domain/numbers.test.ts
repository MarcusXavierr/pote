import assert from "node:assert/strict"
import { test } from "node:test"
import { formatNumber, parseNumber } from "./numbers.ts"

test("Portuguese numbers use a dot for thousands and a comma for decimals", () => {
  assert.equal(formatNumber(2100, "pt-BR"), "2.100")
  assert.equal(formatNumber(41.6, "pt-BR", 1), "41,6")
})

test("English numbers use a comma for thousands and a dot for decimals", () => {
  assert.equal(formatNumber(2100, "en"), "2,100")
  assert.equal(formatNumber(41.6, "en", 1), "41.6")
})

test("a number is rounded to the decimals asked for, with no trailing zeros", () => {
  assert.equal(formatNumber(41.66, "pt-BR", 1), "41,7")
  assert.equal(formatNumber(41, "pt-BR", 1), "41")
  assert.equal(formatNumber(41.6, "pt-BR"), "42")
})

for (const [text, value] of [
  ["2100", 2100],
  ["2.100", 2100],
  [" 2.100 ", 2100],
  ["41,6", 41.6],
  ["1.234,5", 1234.5],
  ["1.000.000", 1_000_000],
  ["41.600", 41_600],
  ["-5", -5],
  ["0,5", 0.5],
] as const) {
  test(`"${text}" typed in Portuguese is ${value}`, () => {
    assert.equal(parseNumber(text, "pt-BR"), value)
  })
}

for (const [text, value] of [
  ["2100", 2100],
  ["2,100", 2100],
  ["41.6", 41.6],
  ["1,234.5", 1234.5],
] as const) {
  test(`"${text}" typed in English is ${value}`, () => {
    assert.equal(parseNumber(text, "en"), value)
  })
}

for (const [text, locale] of [
  ["41.6", "pt-BR"],
  ["1.2345", "pt-BR"],
  ["0.500", "pt-BR"],
  ["12.34.567", "pt-BR"],
  ["", "pt-BR"],
  ["abc", "pt-BR"],
  [",5", "pt-BR"],
  ["5,", "pt-BR"],
  ["41,6", "en"],
  ["0,500", "en"],
] as const) {
  test(`"${text}" is not a number in ${locale}`, () => {
    assert.equal(parseNumber(text, locale), undefined)
  })
}
