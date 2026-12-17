import test from "node:test"
import assert from "node:assert/strict"
import { alphabetical, moveItem, orderToSave, sameOrder } from "./subjectOrder.ts"

const english = { id: 5, name: "English Language" }
const maths = { id: 4, name: "Mathematics" }
const biology = { id: 6, name: "Biology" }

test("moving a subject up or down, never past either end", () => {
  const list = [biology, english, maths]
  assert.deepEqual(moveItem(list, 2, -1), [biology, maths, english])
  assert.deepEqual(moveItem(list, 0, 1), [english, biology, maths])
  assert.deepEqual(moveItem(list, 0, -1), list)
  assert.deepEqual(moveItem(list, 2, 1), list)
  assert.deepEqual(list, [biology, english, maths], "the original list is not changed")
})

test("an A–Z order is saved as no order; anything else as the IDs in order", () => {
  assert.deepEqual(orderToSave([biology, english, maths]), [])
  assert.deepEqual(orderToSave([english, maths, biology]), [5, 4, 6])
  assert.deepEqual(orderToSave([]), [])
  assert.deepEqual(alphabetical([maths, english, biology]).map((subject) => subject.id), [6, 5, 4])
})

test("same order compares subject IDs position by position", () => {
  assert.equal(sameOrder([english, maths], [english, maths]), true)
  assert.equal(sameOrder([english, maths], [maths, english]), false)
  assert.equal(sameOrder([english], [english, maths]), false)
})
