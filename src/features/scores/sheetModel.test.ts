import test from "node:test"
import assert from "node:assert/strict"
import { applyCbtScores, buildEntries, cellError, cellKey, changedKeys, detailsToCells, initialValues, invalidCells, rowTotal, sanitizeInput, type ScoreComponent, type SheetStudent } from "./sheetModel.ts"

const components: ScoreComponent[] = [
  { id: 1, code: "CA1", name: "First CA", max_score: 20, sort_order: 1, is_exam: false },
  { id: 2, code: "CA2", name: "Second CA", max_score: 20, sort_order: 2, is_exam: false },
  { id: 3, code: "EXAM", name: "Examination", max_score: 60, sort_order: 3, is_exam: true },
]
const students: SheetStudent[] = [
  { id: "a", full_name: "Ada", student_id: "SS3-1", in_class: true, scores: { 1: 18, 2: 17.5 }, total: 35.5, complete: false },
  { id: "b", full_name: "Bola", student_id: "SS3-2", in_class: true, scores: {}, total: null, complete: false },
]

test("server scores become cell text without trailing zeros", () => {
  const values = initialValues({ students, components })
  assert.equal(values[cellKey("a", 1)], "18")
  assert.equal(values[cellKey("a", 2)], "17.5")
  assert.equal(values[cellKey("a", 3)], "")
  assert.equal(Object.keys(values).length, 6)
})

test("cell validation: empty is allowed, maximum and format are enforced", () => {
  assert.equal(cellError("", 20), null)
  assert.equal(cellError("20", 20), null)
  assert.equal(cellError("19.75", 20), null)
  assert.equal(cellError("5.", 20), null)
  assert.equal(cellError(".5", 20), null)
  assert.equal(cellError("20.5", 20), "Maximum is 20")
  assert.equal(cellError("1.234", 20), "Enter a number")
  assert.equal(cellError("abc", 20), "Enter a number")
  assert.equal(sanitizeInput("1a2,55x"), "12.55")
  assert.equal(sanitizeInput("1.2.3"), "1.23")
})

test("only changed cells are sent; emptied cells clear; 17.50 equals 17.5", () => {
  const original = initialValues({ students, components })
  const values = { ...original, [cellKey("a", 2)]: "17.50", [cellKey("a", 1)]: "", [cellKey("b", 3)]: "45" }
  assert.deepEqual(changedKeys(values, original).sort(), [cellKey("a", 1), cellKey("b", 3)].sort())
  assert.deepEqual(buildEntries(values, original).sort((x, y) => x.student_id.localeCompare(y.student_id)), [
    { student_id: "a", component_id: 1, score: null },
    { student_id: "b", component_id: 3, score: 45 },
  ])
})

test("invalid cells and row totals ignore what cannot be saved", () => {
  const values = { ...initialValues({ students, components }), [cellKey("a", 3)]: "61", [cellKey("b", 1)]: "10" }
  assert.deepEqual(invalidCells(values, components), { [cellKey("a", 3)]: "Maximum is 60" })
  assert.deepEqual(rowTotal(values, "a", components), { total: 35.5, filled: 2 })
  assert.deepEqual(rowTotal(values, "b", components), { total: 10, filled: 1 })
})

test("CBT import fills only usable rows, and can keep existing scores", () => {
  const values = initialValues({ students, components })
  const rows = [
    { student_id: "a", full_name: "Ada", student_code: "SS3-1", status: "ok" as const, raw_score: 30, raw_max: 40, scaled: 15 },
    { student_id: "b", full_name: "Bola", student_code: "SS3-2", status: "ok" as const, raw_score: 36, raw_max: 40, scaled: 18 },
    { student_id: "z", full_name: "Not on sheet", student_code: null, status: "ok" as const, raw_score: 1, raw_max: 1, scaled: 20 },
    { student_id: "b", full_name: "Bola", student_code: "SS3-2", status: "not_taken" as const, raw_score: null, raw_max: null, scaled: null },
  ]
  const keep = applyCbtScores(values, rows, 1, true)
  assert.equal(keep.values[cellKey("a", 1)], "18")
  assert.equal(keep.values[cellKey("b", 1)], "18")
  assert.deepEqual([keep.applied, keep.skipped], [1, 1])
  assert.equal(cellKey("z", 1) in keep.values, false)
  const overwrite = applyCbtScores(values, rows, 1, false)
  assert.equal(overwrite.values[cellKey("a", 1)], "15")
  assert.equal(overwrite.applied, 2)
})

test("server validation details point back at the cells that were sent", () => {
  const entries = [{ student_id: "a", component_id: 1, score: 5 }, { student_id: "b", component_id: 3, score: 70 }]
  assert.deepEqual(detailsToCells([{ field: "entries[1]", issue: "Examination must be between 0 and 60" }, { field: "other", issue: "x" }], entries), { [cellKey("b", 3)]: "Examination must be between 0 and 60" })
  assert.deepEqual(detailsToCells(undefined, entries), {})
})
