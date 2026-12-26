import assert from "node:assert/strict"
import { test } from "node:test"
import { parsePlainSearch, stringifyPlainSearch } from "./plainSearch.ts"

test("every value is a text, and a repeated one is a list", () => {
  assert.deepEqual(parsePlainSearch("?m=560&id=12345e67&tag=a&tag=b&on=true&none="), {
    m: "560",
    id: "12345e67",
    tag: ["a", "b"],
    on: "true",
    none: "",
  })
})

for (const text of [
  "",
  "?m=560.t410-148.t3-100",
  "?id=12345e67&tag=a&tag=b",
  "?q=%22a%22&n=%7B%7D",
]) {
  test(`"${text}" is the same after reading and writing it`, () => {
    assert.equal(stringifyPlainSearch(parsePlainSearch(text)), text)
  })
}

test("what is undefined is left out", () => {
  assert.equal(stringifyPlainSearch({ m: undefined, tag: "a" }), "?tag=a")
  assert.equal(stringifyPlainSearch({ m: undefined }), "")
})
