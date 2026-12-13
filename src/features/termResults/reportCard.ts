/**
 * Term report cards (API migrations 017 and 018): pure helpers shared by the broadsheet
 * (admin and class teacher) and the student's own report card. Everything printed comes
 * from the server — totals, grades, positions and averages are shown as given, never
 * recalculated (the average is only re-expressed as a percentage of the subject maximum).
 * Unit-tested in reportCard.test.ts.
 */

import type { Broadsheet, ClassLevelRef, GradeBand, PersonRef, RatingLevel, RatingTrait, ReportComponent, ReportSettings, ReportStudent, ReportTerm, StudentReport, SubjectStat } from "./types.ts"

export interface ReportCard {
  term: ReportTerm
  class_level: ClassLevelRef
  components: ReportComponent[]
  grade_scale: GradeBand[]
  max_total: number
  /** Subjects the student has a result in, with class statistics. */
  subjects: SubjectStat[]
  class_size: number
  class_average: number | null
  class_teacher: PersonRef | null
  settings: ReportSettings
  rating_traits: RatingTrait[]
  rating_scale: RatingLevel[]
  student: ReportStudent
}

export const SCHOOL_NAME = "Guaranteed Future Model Schools"
export const SCHOOL_ADDRESS = "Ado-Ekiti, Ekiti State"
const DASH = "—"
const NO_SETTINGS: ReportSettings = { school_days: null, next_term_begins: null }

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 22nd. */
export function ordinal(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  const n = Math.trunc(value)
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"
  return `${n}${suffix}`
}

/** Up to 2 decimals without trailing zeros; a dash for no value. */
export function formatScore(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH
  return String(Math.round(value * 100) / 100)
}

/** The average as a percentage of the subject maximum (1 decimal), e.g. 80.9%. */
export function averagePercent(average: number | null | undefined, maxTotal: number) {
  if (average === null || average === undefined || !Number.isFinite(average) || !(maxTotal > 0)) return DASH
  return `${Math.round((average / maxTotal) * 1000) / 10}%`
}

/** Days absent = school days opened − days present (never below 0); null when either is missing. */
export function daysAbsent(schoolDays: number | null | undefined, present: number | null | undefined) {
  if (schoolDays === null || schoolDays === undefined || present === null || present === undefined) return null
  return Math.max(0, schoolDays - present)
}

/** "2027-01-11" → "Monday, 11 January 2027" (the date as stored, no time-zone shift). */
export function formatTermDate(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
}

export const termLabel = (term: ReportTerm) => `${term.name}${term.session_name ? `, ${term.session_name}` : ""}`

export function reportCardFromBroadsheet(sheet: Broadsheet, student: ReportStudent): ReportCard {
  return {
    term: sheet.term,
    class_level: sheet.class_level,
    components: sheet.components,
    grade_scale: sheet.grade_scale,
    max_total: sheet.max_total,
    subjects: sheet.subjects.filter((subject) => student.subjects[subject.id]),
    class_size: sheet.ranked_count,
    class_average: sheet.class_average,
    class_teacher: sheet.class_teacher,
    settings: sheet.settings ?? NO_SETTINGS,
    rating_traits: sheet.rating_traits ?? [],
    rating_scale: sheet.rating_scale ?? [],
    student,
  }
}

export function reportCardFromStudentReport(report: StudentReport): ReportCard {
  return {
    term: report.term,
    class_level: report.class_level,
    components: report.components,
    grade_scale: report.grade_scale,
    max_total: report.max_total,
    subjects: report.subjects.filter((subject) => report.student.subjects[subject.id]),
    class_size: report.class_size,
    class_average: report.class_average,
    class_teacher: report.class_teacher,
    settings: report.settings ?? NO_SETTINGS,
    rating_traits: report.rating_traits ?? [],
    rating_scale: report.rating_scale ?? [],
    student: report.student,
  }
}

/** Students on the broadsheet who have at least one score (others get no report card). */
export const studentsWithResults = (sheet: Broadsheet) => sheet.students.filter((student) => student.subject_count > 0)

export interface ReleaseCheck {
  /** Subject results with a score column still empty. */
  incompleteResults: number
  /** Active students of the class with no score at all this term. */
  studentsWithoutScores: number
  missingClassTeacherComments: number
  missingPrincipalComments: number
  /** Migration 018 (all 0 / false until it is applied). */
  missingAttendance: number
  incompleteRatings: number
  schoolDaysNotSet: boolean
  nextTermNotSet: boolean
}

/** What is still missing before release; shown to the administrator in the release confirmation. */
export function releaseCheck(sheet: Broadsheet): ReleaseCheck {
  const withResults = studentsWithResults(sheet)
  const extras = sheet.extras_ready === true
  const traits = sheet.rating_traits ?? []
  return {
    incompleteResults: withResults.reduce((sum, student) => sum + Object.values(student.subjects).filter((result) => !result.complete).length, 0),
    studentsWithoutScores: sheet.students.filter((student) => student.in_class && student.subject_count === 0).length,
    missingClassTeacherComments: withResults.filter((student) => !student.class_teacher_comment).length,
    missingPrincipalComments: withResults.filter((student) => !student.principal_comment).length,
    missingAttendance: extras ? withResults.filter((student) => student.days_present === null || student.days_present === undefined).length : 0,
    incompleteRatings: extras && traits.length ? withResults.filter((student) => traits.some((trait) => !student.ratings?.[trait.key])).length : 0,
    schoolDaysNotSet: extras && (sheet.settings?.school_days ?? null) === null,
    nextTermNotSet: extras && !sheet.settings?.next_term_begins,
  }
}

export function releaseWarnings(check: ReleaseCheck) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  const list: string[] = []
  if (check.incompleteResults) list.push(`${plural(check.incompleteResults, "subject result has", "subject results have")} a score column still empty`)
  if (check.studentsWithoutScores) list.push(`${plural(check.studentsWithoutScores, "student has", "students have")} no scores this term and will get no report card`)
  if (check.missingClassTeacherComments) list.push(`${plural(check.missingClassTeacherComments, "report card has", "report cards have")} no class teacher's comment`)
  if (check.missingPrincipalComments) list.push(`${plural(check.missingPrincipalComments, "report card has", "report cards have")} no principal's comment`)
  if (check.schoolDaysNotSet) list.push("the number of school days opened is not set for this term")
  if (check.missingAttendance) list.push(`${plural(check.missingAttendance, "report card has", "report cards have")} no days present`)
  if (check.incompleteRatings) list.push(`${plural(check.incompleteRatings, "report card has", "report cards have")} behaviour or skills ratings missing`)
  if (check.nextTermNotSet) list.push("the next term date is not set")
  return list
}

// --- comments editing ------------------------------------------------------------------

export type CommentField = "class_teacher_comment" | "principal_comment"
export type CommentDraft = Record<string, Partial<Record<CommentField, string>>>
export const MAX_COMMENT_LENGTH = 500

const tidy = (value: string | null | undefined) => String(value ?? "").trim().replace(/\s+/g, " ")

export function initialComments(students: ReportStudent[]): CommentDraft {
  return Object.fromEntries(students.map((student) => [student.id, { class_teacher_comment: student.class_teacher_comment ?? "", principal_comment: student.principal_comment ?? "" }]))
}

/** Changed comments in the fields the caller may write, ready for PUT /api/results/comments. */
export function changedComments(students: ReportStudent[], draft: CommentDraft, fields: CommentField[]) {
  const entries: Array<{ student_id: string } & Partial<Record<CommentField, string | null>>> = []
  for (const student of students) {
    const entry: { student_id: string } & Partial<Record<CommentField, string | null>> = { student_id: student.id }
    let changed = false
    for (const field of fields) {
      const next = tidy(draft[student.id]?.[field])
      if (next !== tidy(student[field])) { entry[field] = next || null; changed = true }
    }
    if (changed) entries.push(entry)
  }
  return entries
}

export function tooLongComments(draft: CommentDraft, fields: CommentField[]) {
  return Object.entries(draft).filter(([, value]) => fields.some((field) => tidy(value[field]).length > MAX_COMMENT_LENGTH)).map(([id]) => id)
}

// --- attendance and ratings editing (migration 018) --------------------------------------

/** Per student: days present as typed ("" = empty) and each trait's rating ("" = not rated). */
export type RecordDraft = Record<string, { days: string; ratings: Record<string, string> }>
export type RecordEntry = { student_id: string; days_present?: number | null; ratings?: Record<string, number | null> }

export function initialRecords(students: ReportStudent[], traits: RatingTrait[]): RecordDraft {
  return Object.fromEntries(students.map((student) => [student.id, {
    days: student.days_present === null || student.days_present === undefined ? "" : String(student.days_present),
    ratings: Object.fromEntries(traits.map((trait) => [trait.key, student.ratings?.[trait.key] ? String(student.ratings[trait.key]) : ""])),
  }]))
}

/** Days present that are not a whole number from 0 to the school days opened (366 when not set). */
export function invalidDays(draft: RecordDraft, schoolDays: number | null) {
  const max = schoolDays ?? 366
  return Object.entries(draft).filter(([, value]) => {
    const text = value.days.trim()
    if (text === "") return false
    const days = Number(text)
    return !/^\d+$/.test(text) || days > max
  }).map(([id]) => id)
}

/** Changed days present and ratings only, ready for PUT /api/results/records (null clears). */
export function changedRecords(students: ReportStudent[], draft: RecordDraft, traits: RatingTrait[]): RecordEntry[] {
  const entries: RecordEntry[] = []
  for (const student of students) {
    const value = draft[student.id]
    if (!value) continue
    const entry: RecordEntry = { student_id: student.id }
    const days = value.days.trim()
    const nextDays = days === "" ? null : Number(days)
    if (nextDays !== (student.days_present ?? null)) entry.days_present = nextDays
    const ratings: Record<string, number | null> = {}
    for (const trait of traits) {
      const text = value.ratings[trait.key] ?? ""
      const next = text === "" ? null : Number(text)
      if (next !== (student.ratings?.[trait.key] ?? null)) ratings[trait.key] = next
    }
    if (Object.keys(ratings).length) entry.ratings = ratings
    if ("days_present" in entry || entry.ratings) entries.push(entry)
  }
  return entries
}

// --- printable report cards (the "Termly Academic Report" layout) -------------------------

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string))

function gradeKey(scale: GradeBand[]) {
  return [...scale].sort((a, b) => b.min_score - a.min_score).map((band, index, list) => {
    const previous = list[index - 1]
    const upper = !previous ? 100 : previous.min_score - (Number.isInteger(previous.min_score) && Number.isInteger(band.min_score) ? 1 : 0.01)
    return `<span>${escapeHtml(band.grade)}: ${escapeHtml(band.min_score)}–${escapeHtml(formatScore(upper))}</span>`
  }).join(" &nbsp;|&nbsp; ")
}

function ratingsTable(title: string, traits: RatingTrait[], ratings: Record<string, number>) {
  const rows = traits.map((trait) => `<tr><td>${escapeHtml(trait.label)}</td><td class="center">${ratings[trait.key] ? escapeHtml(ratings[trait.key]) : DASH}</td></tr>`).join("")
  return `<table class="ratings"><thead><tr><th>${escapeHtml(title)}</th><th class="center rating-col">Rating</th></tr></thead><tbody>${rows}</tbody></table>`
}

function cardHtml(card: ReportCard, logoUrl: string) {
  const { student, settings } = card
  const columns = [...card.components].sort((a, b) => a.sort_order - b.sort_order)
  const anyIncomplete = card.subjects.some((subject) => student.subjects[subject.id] && !student.subjects[subject.id]!.complete)
  const absent = daysAbsent(settings.school_days, student.days_present)
  const nextTerm = formatTermDate(settings.next_term_begins)
  const behaviour = card.rating_traits.filter((trait) => trait.group === "behaviour")
  const skills = card.rating_traits.filter((trait) => trait.group === "skills")
  const possible = student.subject_count * card.max_total

  const rows = card.subjects.length
    ? card.subjects.map((subject) => {
      const result = student.subjects[subject.id]!
      return `<tr>
        <td>${escapeHtml(subject.name)}</td>
        ${columns.map((column) => `<td class="center">${escapeHtml(formatScore(result.scores[column.id]))}</td>`).join("")}
        <td class="center"><strong>${escapeHtml(formatScore(result.total))}</strong>${result.complete ? "" : "*"}</td>
        <td class="center"><strong>${escapeHtml(result.grade ?? DASH)}</strong></td>
        <td class="center">${escapeHtml(result.remark ?? DASH)}</td>
        <td class="center">${escapeHtml(ordinal(result.position))}</td>
      </tr>`
    }).join("")
    : `<tr><td colspan="${columns.length + 5}" class="center muted">No scores recorded this term.</td></tr>`

  const box = (label: string, value: string) => `<div class="box"><div class="label">${label}</div><div class="value">${value}</div></div>`
  const scale = card.rating_scale.length ? card.rating_scale : [{ value: 5, label: "Excellent" }, { value: 4, label: "Very Good" }, { value: 3, label: "Good" }, { value: 2, label: "Fair" }, { value: 1, label: "Needs Improvement" }]

  return `<section class="card">
<header>
  <img src="${escapeHtml(logoUrl)}" alt="">
  <div class="heading">
    <h1>${escapeHtml(SCHOOL_NAME.toUpperCase())}</h1>
    <div class="address">${escapeHtml(SCHOOL_ADDRESS)}</div>
    <div class="rule"></div>
    <h2>TERMLY ACADEMIC REPORT</h2>
    <div class="session">${escapeHtml(card.term.session_name ? `${card.term.session_name} Academic Session` : "Academic Session")} &bull; ${escapeHtml(card.term.name)}</div>
  </div>
</header>
<div class="identity">
  <table class="info">
    <tr><td class="label">Student:</td><td><strong>${escapeHtml(student.full_name)}</strong></td></tr>
    <tr><td class="label">Admission No.:</td><td><strong>${escapeHtml(student.student_id || DASH)}</strong></td></tr>
    <tr><td class="label">Class:</td><td><strong>${escapeHtml(card.class_level.name)}</strong></td></tr>
    <tr class="attendance"><td colspan="2"><strong>School Days:</strong> ${escapeHtml(settings.school_days ?? DASH)} &nbsp;|&nbsp; <strong>Days Present:</strong> ${escapeHtml(student.days_present ?? DASH)} &nbsp;|&nbsp; <strong>Days Absent:</strong> ${escapeHtml(absent ?? DASH)}</td></tr>
  </table>
  <div class="photo"><span>PHOTO</span></div>
</div>
<table class="scores">
  <thead><tr><th class="subject">Subject</th>${columns.map((column) => `<th class="center">${escapeHtml(column.code)}<div class="max">(${escapeHtml(column.max_score)})</div></th>`).join("")}<th class="center">Total<div class="max">(${escapeHtml(card.max_total)})</div></th><th class="center">Grade</th><th class="center">Remark</th><th class="center">Position</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
${anyIncomplete ? '<p class="note">* Not every score was recorded for this subject; the total is of the scores recorded.</p>' : ""}
<div class="summary">
  ${box("Total Score", `${escapeHtml(formatScore(student.total))}${possible ? ` / ${escapeHtml(possible)}` : ""}`)}
  ${box("Average", escapeHtml(averagePercent(student.average, card.max_total)))}
  ${box("Overall Grade", escapeHtml(student.grade ?? DASH))}
  ${box("Position", `${escapeHtml(ordinal(student.position))}${card.class_size ? ` <small>of ${escapeHtml(card.class_size)}</small>` : ""}`)}
  ${box("Class Average", escapeHtml(averagePercent(card.class_average, card.max_total)))}
</div>
<div class="traits">
  ${ratingsTable("Behaviour & Attitude", behaviour, student.ratings ?? {})}
  ${ratingsTable("Practical Skills", skills, student.ratings ?? {})}
</div>
<p class="scale"><strong>Ratings:</strong> ${scale.map((level) => `${escapeHtml(level.value)} ${escapeHtml(level.label)}`).join(" &bull; ")}</p>
<table class="comments">
  <tr><td class="label">Class Teacher:</td><td>${student.class_teacher_comment ? escapeHtml(student.class_teacher_comment) : '<span class="muted">No comment.</span>'}</td></tr>
  <tr><td class="label">Principal:</td><td>${student.principal_comment ? escapeHtml(student.principal_comment) : '<span class="muted">No comment.</span>'}</td></tr>
</table>
<div class="signatures">
  <div><div class="line"></div>Class Teacher&apos;s Signature${card.class_teacher ? `<div class="muted">${escapeHtml(card.class_teacher.full_name)}</div>` : ""}</div>
  <div><div class="line"></div>Principal&apos;s Signature</div>
</div>
<div class="bottom">
  <div><strong>Next Term Begins:</strong> ${nextTerm ? escapeHtml(nextTerm) : '<span class="blank"></span>'}</div>
  <div class="grades">${gradeKey(card.grade_scale)}</div>
</div>
<footer><span>${escapeHtml(SCHOOL_NAME)} &bull; ${escapeHtml(SCHOOL_ADDRESS)}</span><span>Computer-generated report</span></footer>
</section>`
}

/** One A4 page per card. Used for a single student and for a whole class. */
export function buildReportCardsHtml(cards: ReportCard[], logoUrl: string, title = "Report cards") {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1c0a04; margin: 0; font-size: 11px; font-variant-numeric: lining-nums tabular-nums; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .card { page-break-after: always; break-after: page; }
  .card:last-child { page-break-after: auto; break-after: auto; }
  .muted { color: #7a5c3a; font-weight: 400; }
  .center { text-align: center; }
  header { display: flex; align-items: center; gap: 16px; margin-bottom: 10px; }
  header img { width: 84px; height: 84px; object-fit: contain; }
  .heading { flex: 1; text-align: center; }
  h1 { margin: 0; font-size: 21px; letter-spacing: .02em; color: #1c0a04; }
  .address { font-size: 12px; margin-top: 2px; }
  .rule { height: 2px; background: #8b0000; margin: 6px 30px; }
  h2 { margin: 0; font-size: 17px; color: #8b0000; letter-spacing: .03em; }
  .session { font-size: 11.5px; margin-top: 2px; }
  .identity { display: flex; gap: 10px; border: 1px solid #d9c6b2; padding: 6px; margin-bottom: 10px; }
  .info { flex: 1; border-collapse: collapse; }
  .info td { padding: 5px 8px; border-bottom: 1px solid #eadfd3; }
  .info td.label { width: 120px; color: #3a2a1c; }
  .info tr.attendance td { background: #fbefef; border-bottom: 0; padding: 7px 8px; }
  .photo { width: 104px; min-height: 118px; border: 1px solid #d9c6b2; background: #f4eeee; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 8px; color: #9a8a80; font-size: 11px; font-weight: 700; letter-spacing: .05em; }
  table.scores, table.ratings, table.comments { width: 100%; border-collapse: collapse; }
  .scores th, .ratings th { background: #8b0000; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: .03em; padding: 5px 6px; border: 1px solid #8b0000; text-align: left; }
  .scores th.center, .ratings th.center { text-align: center; }
  .scores th .max { font-weight: 400; font-size: 9.5px; text-transform: none; }
  .scores td { border: 1px solid #e3d6c8; padding: 4px 6px; }
  .scores th.subject { width: 30%; }
  .note { margin: 4px 0 0; font-size: 9.5px; color: #7a5c3a; }
  .summary { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 10px 0; }
  .box { border: 1px solid #d9c6b2; text-align: center; }
  .box .label { background: #fbefef; font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; padding: 4px 2px; }
  .box .value { font-size: 16px; font-weight: 700; padding: 5px 2px; }
  .box .value small { font-size: 10px; font-weight: 400; }
  .traits { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  .ratings td { border: 1px solid #e3d6c8; padding: 3px 6px; }
  .ratings .rating-col { width: 70px; }
  .scale { text-align: center; font-size: 10px; margin: 6px 0 8px; }
  .comments { border: 1px solid #d9c6b2; }
  .comments td { padding: 6px 8px; border-bottom: 1px solid #eadfd3; vertical-align: top; }
  .comments tr:last-child td { border-bottom: 0; }
  .comments td.label { width: 110px; font-weight: 700; color: #8b0000; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 80px; margin: 30px 30px 0; text-align: center; font-size: 10.5px; }
  .signatures .line { border-top: 1px solid #1c0a04; margin-bottom: 4px; }
  .bottom { margin-top: 16px; font-size: 10.5px; }
  .bottom .blank { display: inline-block; width: 170px; border-bottom: 1px solid #1c0a04; }
  .bottom .grades { margin-top: 6px; font-size: 9.5px; text-align: center; color: #3a2a1c; }
  .bottom .grades span { white-space: nowrap; }
  footer { display: flex; justify-content: space-between; border-top: 2px solid #8b0000; margin-top: 8px; padding-top: 4px; font-size: 9px; color: #7a5c3a; }
</style></head><body>
${cards.map((card) => cardHtml(card, logoUrl)).join("\n")}
<script>window.addEventListener("load", function () { setTimeout(function () { window.print() }, 200) })</script>
</body></html>`
}
