import test from "node:test"
import assert from "node:assert/strict"
import { buildReportCardsHtml, changedComments, formatScore, initialComments, ordinal, releaseCheck, releaseWarnings, reportCardFromBroadsheet, tooLongComments } from "./reportCard.ts"
import type { Broadsheet, ReportStudent } from "./types.ts"

const student = (overrides: Partial<ReportStudent>): ReportStudent => ({
  id: "s1", full_name: "Ada Obi", student_id: "SS1-0001", in_class: true, subjects: {}, total: null, subject_count: 0, average: null,
  grade: null, remark: null, position: null, class_teacher_comment: null, principal_comment: null, ...overrides,
})

const sheet = (): Broadsheet => ({
  term: { id: 1, name: "First Term", term_number: 1, is_current: true, session_name: "2026/2027" },
  class_level: { id: 1, code: "SS1", name: "Senior Secondary 1" },
  components: [
    { id: 3, code: "EXAM", name: "Examination", max_score: 60, sort_order: 3, is_exam: true },
    { id: 1, code: "CA1", name: "First CA", max_score: 20, sort_order: 1, is_exam: false },
    { id: 2, code: "CA2", name: "Second CA", max_score: 20, sort_order: 2, is_exam: false },
  ],
  grade_scale: [{ grade: "A1", min_score: 75, remark: "Excellent" }, { grade: "F9", min_score: 0, remark: "Fail" }],
  max_total: 100,
  subjects: [{ id: 4, name: "Mathematics", count: 2, average: 62.5, highest: 80, lowest: 45 }, { id: 5, name: "English", count: 1, average: 55, highest: 55, lowest: 55 }],
  students: [
    student({ id: "s1", full_name: "Ada <Obi>", subjects: { 4: { scores: { 1: 20, 3: 60 }, total: 80, complete: false, grade: "A1", remark: "Excellent", position: 1 } }, total: 80, subject_count: 1, average: 80, grade: "A1", remark: "Excellent", position: 1, class_teacher_comment: "Good" }),
    student({ id: "s2", full_name: "Bayo", subjects: { 4: { scores: { 1: 10, 2: 10, 3: 25 }, total: 45, complete: true, grade: "F9", remark: "Fail", position: 2 }, 5: { scores: { 1: 15, 2: 10, 3: 30 }, total: 55, complete: true, grade: "F9", remark: "Fail", position: 1 } }, total: 100, subject_count: 2, average: 50, grade: "F9", remark: "Fail", position: 2, principal_comment: "Work harder" }),
    student({ id: "s3", full_name: "Chidi" }),
  ],
  ranked_count: 2,
  class_average: 65,
  release: { released: false, released_at: null },
  class_teacher: { id: "t1", full_name: "Mrs Bello" },
})

test("ordinal positions", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"])
  assert.equal(ordinal(null), "—")
})

test("scores show up to 2 decimals and a dash when missing", () => {
  assert.equal(formatScore(17.5), "17.5")
  assert.equal(formatScore(61.8333), "61.83")
  assert.equal(formatScore(null), "—")
})

test("release check counts incomplete results, students without scores and missing comments", () => {
  const check = releaseCheck(sheet())
  assert.deepEqual(check, { incompleteResults: 1, studentsWithoutScores: 1, missingClassTeacherComments: 1, missingPrincipalComments: 1 })
  assert.deepEqual(releaseWarnings(check), [
    "1 subject result has a score column still empty",
    "1 student has no scores this term and will get no report card",
    "1 report card has no class teacher's comment",
    "1 report card has no principal's comment",
  ])
  assert.deepEqual(releaseWarnings({ incompleteResults: 0, studentsWithoutScores: 0, missingClassTeacherComments: 0, missingPrincipalComments: 0 }), [])
})

test("only changed comments in the caller's fields are sent; cleared text becomes null", () => {
  const students = sheet().students
  const draft = initialComments(students)
  draft.s1 = { class_teacher_comment: "  Good  ", principal_comment: "" } // only spacing changed
  draft.s2 = { class_teacher_comment: "Improving steadily.", principal_comment: "" } // principal cleared
  draft.s3 = { class_teacher_comment: "", principal_comment: "Welcome" }
  assert.deepEqual(changedComments(students, draft, ["class_teacher_comment"]), [{ student_id: "s2", class_teacher_comment: "Improving steadily." }])
  assert.deepEqual(changedComments(students, draft, ["class_teacher_comment", "principal_comment"]), [
    { student_id: "s2", class_teacher_comment: "Improving steadily.", principal_comment: null },
    { student_id: "s3", principal_comment: "Welcome" },
  ])
  draft.s3 = { class_teacher_comment: "x".repeat(501) }
  assert.deepEqual(tooLongComments(draft, ["class_teacher_comment"]), ["s3"])
  assert.deepEqual(tooLongComments(draft, ["principal_comment"]), [])
})

test("report card HTML: escaped, columns in order, only the student's subjects, incomplete marked", () => {
  const data = sheet()
  const card = reportCardFromBroadsheet(data, data.students[0]!)
  assert.deepEqual(card.subjects.map((subject) => subject.name), ["Mathematics"])
  const html = buildReportCardsHtml([card], "https://example.test/logo.png", "SS1 <report>")
  assert.ok(html.includes("Ada &lt;Obi&gt;") && !html.includes("Ada <Obi>"))
  assert.ok(html.includes("<title>SS1 &lt;report&gt;</title>"))
  assert.ok(html.indexOf(">CA1<") < html.indexOf(">CA2<") && html.indexOf(">CA2<") < html.indexOf(">EXAM<"))
  assert.ok(!html.includes("English"))
  assert.ok(html.includes("<strong>80</strong>*"))
  assert.ok(html.includes("Position of 2"))
  assert.ok(html.includes("1st"))
  assert.ok(html.includes("Mrs Bello"))
  assert.ok(html.includes("No comment."), "missing principal comment")
  assert.ok(html.includes("<strong>A1</strong> 75–100 Excellent"))
  assert.ok(html.includes("<strong>F9</strong> 0–74 Fail"))
  const both = buildReportCardsHtml([card, reportCardFromBroadsheet(data, data.students[1]!)], "logo.png")
  assert.equal(both.split('<section class="card">').length - 1, 2)
})
