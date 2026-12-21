import test from "node:test"
import assert from "node:assert/strict"
import { averagePercent, buildReportCardsHtml, caTotal, gradeKeyLines, changedComments, changedRecords, daysAbsent, formatScore, formatTermDate, initialComments, initialRecords, invalidDays, ordinal, releaseCheck, releaseWarnings, reportCardFromBroadsheet, reportCardFromStudentReport, MIN_SUBJECT_ROWS, ROOMY_SUBJECTS, tooLongComments } from "./reportCard.ts"
import type { Broadsheet, RatingTrait, ReportStudent } from "./types.ts"

const student = (overrides: Partial<ReportStudent>): ReportStudent => ({
  id: "s1", full_name: "Ada Obi", student_id: "SS1-0001", in_class: true, subjects: {}, total: null, subject_count: 0, average: null,
  grade: null, remark: null, position: null, class_teacher_comment: null, principal_comment: null, days_present: null, ratings: {}, ...overrides,
})

const TRAITS: RatingTrait[] = [
  { key: "punctuality", label: "Punctuality", group: "behaviour" },
  { key: "neatness", label: "Neatness", group: "behaviour" },
  { key: "creativity", label: "Creativity", group: "skills" },
]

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
  extras_ready: false,
  settings: { school_days: null, next_term_begins: null },
  rating_traits: TRAITS,
  rating_scale: [{ value: 5, label: "Excellent" }, { value: 4, label: "Very Good" }, { value: 3, label: "Good" }, { value: 2, label: "Fair" }, { value: 1, label: "Needs Improvement" }],
})

const NO_EXTRAS = { missingAttendance: 0, incompleteRatings: 0, schoolDaysNotSet: false, nextTermNotSet: false, missingAdmissionNumbers: 0 }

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
  assert.deepEqual(check, { incompleteResults: 1, studentsWithoutScores: 1, missingClassTeacherComments: 1, missingPrincipalComments: 1, ...NO_EXTRAS })
  assert.deepEqual(releaseWarnings(check), [
    "1 subject result has a score column still empty",
    "1 student has no scores this term and will get no report card",
    "1 report card has no class teacher's comment",
    "1 report card has no head teacher's comment",
  ])
  assert.deepEqual(releaseWarnings({ incompleteResults: 0, studentsWithoutScores: 0, missingClassTeacherComments: 0, missingPrincipalComments: 0, ...NO_EXTRAS }), [])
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

test("release check adds attendance, ratings and term details once migration 018 is applied", () => {
  const data = sheet()
  data.extras_ready = true
  data.students[0]!.days_present = 60
  data.students[0]!.ratings = { punctuality: 5, neatness: 4, creativity: 3 }
  data.students[1]!.ratings = { punctuality: 5 }
  const check = releaseCheck(data)
  assert.deepEqual({ missingAttendance: check.missingAttendance, incompleteRatings: check.incompleteRatings, schoolDaysNotSet: check.schoolDaysNotSet, nextTermNotSet: check.nextTermNotSet },
    { missingAttendance: 1, incompleteRatings: 1, schoolDaysNotSet: true, nextTermNotSet: true })
  assert.deepEqual(releaseWarnings(check).slice(4), [
    "the number of school days opened is not set for this term",
    "1 report card has no days present",
    "1 report card has behaviour or practical skills ratings missing",
    "the next term date is not set",
  ])
  data.settings = { school_days: 64, next_term_begins: "2027-01-11" }
  const after = releaseCheck(data)
  assert.equal(after.schoolDaysNotSet, false)
  assert.equal(after.nextTermNotSet, false)
})

test("attendance and date helpers", () => {
  assert.equal(daysAbsent(64, 60), 4)
  assert.equal(daysAbsent(64, 70), 0)
  assert.equal(daysAbsent(null, 60), null)
  assert.equal(daysAbsent(64, null), null)
  assert.equal(averagePercent(80.9, 100), "80.9%")
  assert.equal(averagePercent(61.8333, 100), "61.8%")
  assert.equal(averagePercent(null, 100), "\u2014")
  assert.equal(formatTermDate("2027-01-11"), "Monday, 11 January 2027")
  assert.equal(formatTermDate("2027-02-30"), null)
  assert.equal(formatTermDate(null), null)
  assert.equal(formatTermDate("11/01/2027"), null)
})

test("records: only changed days and ratings are sent; cleared values become null; bad days are caught", () => {
  const students = sheet().students
  students[0]!.days_present = 60
  students[0]!.ratings = { punctuality: 5 }
  const draft = initialRecords(students, TRAITS)
  assert.deepEqual(draft.s1, { days: "60", ratings: { punctuality: "5", neatness: "", creativity: "" } })
  assert.deepEqual(changedRecords(students, draft, TRAITS), [])
  draft.s1 = { days: "", ratings: { punctuality: "", neatness: "4", creativity: "" } }
  draft.s2 = { days: " 58 ", ratings: { punctuality: "", neatness: "", creativity: "" } }
  assert.deepEqual(changedRecords(students, draft, TRAITS), [
    { student_id: "s1", days_present: null, ratings: { punctuality: null, neatness: 4 } },
    { student_id: "s2", days_present: 58 },
  ])
  draft.s3 = { days: "65", ratings: {} }
  assert.deepEqual(invalidDays(draft, 64), ["s3"])
  assert.deepEqual(invalidDays(draft, null), [])
  draft.s3 = { days: "2.5", ratings: {} }
  draft.s2 = { days: "-1", ratings: {} }
  assert.deepEqual(invalidDays(draft, null), ["s2", "s3"])
})

test("report sheet HTML: the paper Report Sheet layout, escaped, class size, subject positions, CA total and ticks", () => {
  const data = sheet()
  data.settings = { school_days: 64, next_term_begins: "2027-01-11" }
  data.students[0]!.days_present = 60
  data.students[0]!.ratings = { punctuality: 5, creativity: 3 }
  data.students[0]!.admission_no = "GFMS/2026/<1>"
  const card = reportCardFromBroadsheet(data, data.students[0]!, "data:image/jpeg;base64,/9j/AAAA")
  assert.deepEqual(card.subjects.map((subject) => subject.name), ["Mathematics"])
  const html = buildReportCardsHtml([card], "https://example.test/logo.png", "SS1 <report>")
  assert.ok(html.includes("ADA &lt;OBI&gt;") && !html.includes("<OBI>"))
  assert.ok(html.includes("<title>SS1 &lt;report&gt;</title>"))
  assert.ok(html.indexOf("First CA") < html.indexOf("Second CA") && html.indexOf("Second CA") < html.indexOf("Examination"))
  assert.ok(html.includes(">A+B<"), "CA total column")
  assert.ok(html.includes("<td>20</td>"), "CA total of the recorded CA scores (20 + nothing)")
  assert.ok(!html.includes("English"))
  assert.ok(html.includes("<strong>80</strong>*"))
  assert.ok(html.includes("REPORT SHEET") && html.includes("SIMILOLUWA, ADO-EKITI, EKITI STATE") && html.includes("TEL: 08060715577, 09081212232"))
  // Client 2026-12-17: the school name stays on one line and subject positions are printed.
  assert.ok(html.includes("<h1>GUARANTEED FUTURE MODEL SCHOOL</h1>") && /h1 \{[^}]*white-space: nowrap/.test(html))
  assert.ok(!html.includes("NUMBER IN CLASS:"), "number in class is omitted")
  assert.ok(html.includes("<th>Position</th>") && html.includes("<td>1st</td>"), "subject position")
  assert.ok(html.includes("GFMS/2026/&lt;1&gt;"), "admission number, escaped")
  assert.ok(html.includes('<img src="data:image/jpeg;base64,/9j/AAAA"'), "passport photo")
  assert.ok(html.includes(">FIRST<") && html.includes(">2026/2027<"))
  assert.ok(html.includes("SCHOOL DAYS OPENED:</span><span class=\"value\">64") && html.includes("DAYS PRESENT:</span><span class=\"value\">60") && html.includes("DAYS ABSENT:</span><span class=\"value\">4"))
  assert.ok(html.includes("TOTAL MARKS OBTAINABLE:</span><span class=\"value\">100"))
  assert.ok(html.includes("80%"), "average as a percentage")
  assert.ok(!html.includes("65%"), "no class average")
  assert.ok(html.includes("<th class=\"trait\">BEHAVIOUR &amp; ATTITUDE</th><th class=\"rating\">RATING</th>"))
  assert.ok(html.includes("<td class=\"trait\">Punctuality</td><td class=\"rating\">5</td>"))
  assert.ok(html.includes("PRACTICAL SKILLS") && html.includes("Ratings:</strong> 5 Excellent  •  4 Very Good"))
  assert.ok(html.includes("Mrs Bello") && html.includes("Head Teacher&apos;s Comment"))
  assert.ok(html.includes("Monday, 11 January 2027"))
  assert.ok(html.includes("A1 = (Excellent) 75 – 100") && html.includes("F9 = (Fail) 0 – 74"))
  assert.ok(!/termly|computer-generated|guaranteedsuccess/i.test(html), "no extra text or website name")
  assert.ok(html.includes("@page { size: A4; margin: 0; }"), "no browser header or footer")
  const both = buildReportCardsHtml([card, reportCardFromBroadsheet(data, data.students[1]!)], "logo.png")
  assert.equal(both.split('<section class="card roomy">').length - 1, 2, "few subjects: larger print")
  assert.ok(both.includes("<span>PASSPORT</span>"), "empty photo box when there is no photo")
})

test("grade key, CA totals and unsafe photo URLs", () => {
  assert.deepEqual(gradeKeyLines([{ grade: "E", min_score: 0, remark: "Below Average" }, { grade: "A", min_score: 70, remark: "Excellent" }, { grade: "B", min_score: 60, remark: "Very Good" }]),
    ["A = (Excellent) 70 – 100", "B = (Very Good) 60 – 69", "E = (Below Average) 0 – 59"])
  const components = sheet().components
  assert.equal(caTotal({ 1: 15, 2: 15, 3: 43 }, components), 30)
  assert.equal(caTotal({ 3: 43 }, components), null)
  const data = sheet()
  const card = reportCardFromBroadsheet(data, data.students[0]!, "javascript:alert(1)")
  assert.ok(!buildReportCardsHtml([card], "logo.png").includes("javascript:"))
})

test("a report from an API without migrations 018 and 019 still prints, with blanks", () => {
  const data = sheet()
  const report = { ...data, class_size: 2, released_at: null, student: data.students[1]! } as unknown as Parameters<typeof reportCardFromStudentReport>[0]
  delete (report as unknown as Record<string, unknown>).settings
  delete (report as unknown as Record<string, unknown>).rating_traits
  const card = reportCardFromStudentReport(report)
  assert.deepEqual(card.settings, { school_days: null, next_term_begins: null })
  assert.deepEqual(card.rating_traits, [])
  assert.equal(card.photo, null)
  const html = buildReportCardsHtml([card], "logo.png")
  assert.ok(html.includes("DAYS ABSENT:</span><span class=\"value\"></span>"))
  assert.ok(html.includes("ADMISSION NO.:</span><span class=\"value\"></span>"))
  assert.ok(!html.includes("PSYCHOMOTOR SKILLS"))
})

test("report sheet fills the A4 page: spare space stretches the sections; long lists print compact", () => {
  const data = sheet()
  const html = buildReportCardsHtml([reportCardFromBroadsheet(data, data.students[1]!)], "logo.png")
  // Client 2026-12-21: no empty band above the bottom bar.
  assert.ok(/\.card > \.scores \{ flex: 6 1 auto; \}/.test(html) && /\.card > \.summary \{ flex: 3 1 auto;/.test(html))
  assert.ok(html.includes(".bar.bottom { margin: 0 -9mm; }"), "the bottom bar no longer takes the spare space")
  assert.ok(html.includes('<section class="card roomy">'))
  const many = Array.from({ length: ROOMY_SUBJECTS + 1 }, (_, index) => ({ id: 100 + index, name: `Subject ${index}`, count: 1, average: 50, highest: 50, lowest: 50 }))
  const student = { ...data.students[1]!, subjects: Object.fromEntries(many.map((subject) => [subject.id, { scores: { 1: 10, 2: 10, 3: 30 }, total: 50, complete: true, grade: "C4", remark: "Credit", position: 1 }])) }
  const long = buildReportCardsHtml([reportCardFromBroadsheet({ ...data, subjects: many }, student)], "logo.png")
  assert.ok(long.includes('<section class="card">'), "more subjects: compact print, still one page")
})

test("the student's own copy has no positions, so no Position column", () => {
  const data = sheet()
  const own = data.students[1]!
  const report = { ...data, class_size: 2, released_at: null, student: { ...own, position: null, subjects: Object.fromEntries(Object.entries(own.subjects).map(([key, result]) => [key, { ...result, position: null }])) } } as unknown as Parameters<typeof reportCardFromStudentReport>[0]
  const html = buildReportCardsHtml([reportCardFromStudentReport(report)], "logo.png")
  assert.ok(!html.includes("<th>Position</th>") && !html.includes("<td>—</td>\n      </tr>"))
  const empty = buildReportCardsHtml([reportCardFromBroadsheet(data, { ...own, subjects: {} })], "logo.png")
  assert.ok(empty.includes('colspan="8" class="empty"'), "spans subject, 3 scores, A+B, total, grade and remark")
  assert.equal(empty.split('<tr class="blank">').length - 1, MIN_SUBJECT_ROWS - 1, "ruled down to the minimum number of rows")
  assert.equal(html.split('<tr class="blank">').length - 1, MIN_SUBJECT_ROWS - 2, "two subjects")
})

test("release check warns about missing admission numbers once migration 019 is applied", () => {
  const data = sheet()
  data.profiles_ready = true
  data.students[0]!.admission_no = "GFMS/1"
  const check = releaseCheck(data)
  assert.equal(check.missingAdmissionNumbers, 1)
  assert.ok(releaseWarnings(check).includes("1 student has no admission number (Students → student details)"))
})
