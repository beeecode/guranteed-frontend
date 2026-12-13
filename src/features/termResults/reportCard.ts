/**
 * Term report cards (API migration 017): pure helpers shared by the broadsheet (admin and
 * class teacher) and the student's own report card. Everything printed comes from the
 * server — totals, grades, positions and averages are shown as given, never recalculated.
 * Unit-tested in reportCard.test.ts.
 */

import type { Broadsheet, GradeBand, ReportComponent, ReportStudent, ReportTerm, StudentReport, SubjectStat, ClassLevelRef, PersonRef } from "./types.ts"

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
  student: ReportStudent
}

const SCHOOL_NAME = "Guaranteed Future Model Schools"
const DASH = "—"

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
}

/** What is still missing before release; shown to the administrator in the release confirmation. */
export function releaseCheck(sheet: Broadsheet): ReleaseCheck {
  const withResults = studentsWithResults(sheet)
  return {
    incompleteResults: withResults.reduce((sum, student) => sum + Object.values(student.subjects).filter((result) => !result.complete).length, 0),
    studentsWithoutScores: sheet.students.filter((student) => student.in_class && student.subject_count === 0).length,
    missingClassTeacherComments: withResults.filter((student) => !student.class_teacher_comment).length,
    missingPrincipalComments: withResults.filter((student) => !student.principal_comment).length,
  }
}

export function releaseWarnings(check: ReleaseCheck) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  const list: string[] = []
  if (check.incompleteResults) list.push(`${plural(check.incompleteResults, "subject result has", "subject results have")} a score column still empty`)
  if (check.studentsWithoutScores) list.push(`${plural(check.studentsWithoutScores, "student has", "students have")} no scores this term and will get no report card`)
  if (check.missingClassTeacherComments) list.push(`${plural(check.missingClassTeacherComments, "report card has", "report cards have")} no class teacher's comment`)
  if (check.missingPrincipalComments) list.push(`${plural(check.missingPrincipalComments, "report card has", "report cards have")} no principal's comment`)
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

// --- printable report cards ----------------------------------------------------------------

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string))

function cardHtml(card: ReportCard, logoUrl: string) {
  const { student } = card
  const columns = [...card.components].sort((a, b) => a.sort_order - b.sort_order)
  const anyIncomplete = card.subjects.some((subject) => student.subjects[subject.id] && !student.subjects[subject.id]!.complete)
  const rows = card.subjects.length
    ? card.subjects.map((subject) => {
      const result = student.subjects[subject.id]!
      return `<tr>
        <td><strong>${escapeHtml(subject.name)}</strong></td>
        ${columns.map((column) => `<td class="num">${escapeHtml(formatScore(result.scores[column.id]))}</td>`).join("")}
        <td class="num"><strong>${escapeHtml(formatScore(result.total))}</strong>${result.complete ? "" : "*"}</td>
        <td class="center"><strong>${escapeHtml(result.grade ?? DASH)}</strong></td>
        <td>${escapeHtml(result.remark ?? DASH)}</td>
        <td class="center">${escapeHtml(ordinal(result.position))}</td>
        <td class="num">${escapeHtml(formatScore(subject.average))}</td>
        <td class="num">${escapeHtml(formatScore(subject.highest))}</td>
        <td class="num">${escapeHtml(formatScore(subject.lowest))}</td>
      </tr>`
    }).join("")
    : `<tr><td colspan="${columns.length + 8}" class="center muted">No scores recorded this term.</td></tr>`
  const key = [...card.grade_scale].sort((a, b) => b.min_score - a.min_score)
    .map((band, index, list) => {
      const upper = index === 0 ? 100 : list[index - 1]!.min_score - (Number.isInteger(list[index - 1]!.min_score) && Number.isInteger(band.min_score) ? 1 : 0.01)
      return `<span><strong>${escapeHtml(band.grade)}</strong> ${escapeHtml(band.min_score)}–${escapeHtml(formatScore(upper))} ${escapeHtml(band.remark)}</span>`
    }).join("")
  const comment = (label: string, text: string | null, signer?: string | null) => `<div class="comment"><div class="label">${label}${signer ? ` <span class="muted">(${escapeHtml(signer)})</span>` : ""}</div><div class="text">${text ? escapeHtml(text) : '<span class="muted">No comment.</span>'}</div></div>`

  return `<section class="card">
<header>
  <img src="${escapeHtml(logoUrl)}" alt="">
  <div><h1>${SCHOOL_NAME}</h1><h2>Terminal Report Card</h2><div class="muted">${escapeHtml(termLabel(card.term))}</div></div>
</header>
<div class="info">
  <div><span>Student</span> <strong>${escapeHtml(student.full_name)}</strong></div>
  <div><span>Student ID</span> <strong>${escapeHtml(student.student_id || DASH)}</strong></div>
  <div><span>Class</span> ${escapeHtml(card.class_level.name)}</div>
  <div><span>Term</span> ${escapeHtml(termLabel(card.term))}</div>
</div>
<div class="stats">
  <div><div class="value">${escapeHtml(ordinal(student.position))}</div><div class="muted">Position${card.class_size ? ` of ${escapeHtml(card.class_size)}` : ""}</div></div>
  <div><div class="value">${escapeHtml(formatScore(student.average))}</div><div class="muted">Average (out of ${escapeHtml(card.max_total)})</div></div>
  <div><div class="value">${escapeHtml(student.grade ?? DASH)}</div><div class="muted">${escapeHtml(student.remark ?? "Overall grade")}</div></div>
  <div><div class="value">${escapeHtml(formatScore(student.total))}</div><div class="muted">Total of ${escapeHtml(student.subject_count)} subject${student.subject_count === 1 ? "" : "s"}</div></div>
  <div><div class="value">${escapeHtml(formatScore(card.class_average))}</div><div class="muted">Class average</div></div>
</div>
<table>
  <thead><tr><th>Subject</th>${columns.map((column) => `<th class="num">${escapeHtml(column.code)}<div class="muted">${escapeHtml(column.max_score)}</div></th>`).join("")}<th class="num">Total<div class="muted">${escapeHtml(card.max_total)}</div></th><th class="center">Grade</th><th>Remark</th><th class="center">Position</th><th class="num">Class avg</th><th class="num">Highest</th><th class="num">Lowest</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
${anyIncomplete ? '<p class="note">* Not every score was recorded for this subject; the total is of the scores recorded.</p>' : ""}
<div class="key"><span class="muted">Grading:</span> ${key}</div>
${comment("Class teacher's comment", student.class_teacher_comment, card.class_teacher?.full_name)}
${comment("Principal's comment", student.principal_comment)}
<div class="signatures"><div>Class teacher</div><div>Principal</div><div>Parent / guardian</div></div>
<footer>${SCHOOL_NAME} · ${escapeHtml(termLabel(card.term))} report card</footer>
</section>`
}

/** One A4 page per card. Used for a single student and for a whole class. */
export function buildReportCardsHtml(cards: ReportCard[], logoUrl: string, title = "Report cards") {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #1c0a04; margin: 0; font-size: 11.5px; }
  .card { page-break-after: always; break-after: page; }
  .card:last-child { page-break-after: auto; break-after: auto; }
  header { display: flex; align-items: center; gap: 14px; border-bottom: 3px solid #8b0000; padding-bottom: 8px; }
  header img { width: 58px; height: 58px; object-fit: contain; }
  h1 { font-size: 18px; margin: 0; color: #8b0000; }
  h2 { font-size: 13px; margin: 2px 0 0; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #5c1010; }
  .muted { color: #7a5c3a; font-size: 10px; font-weight: 400; }
  .center { text-align: center; }
  .info { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 24px; margin: 10px 0; }
  .info div span { color: #7a5c3a; display: inline-block; min-width: 80px; }
  .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 8px 0 10px; }
  .stats > div { border: 1px solid #d9c6b2; border-radius: 8px; padding: 6px; text-align: center; }
  .stats .value { font-size: 16px; font-weight: 700; color: #8b0000; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d9c6b2; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f9f5f1; font-size: 10px; text-transform: uppercase; letter-spacing: .03em; }
  .num { text-align: right; white-space: nowrap; }
  .note { margin: 6px 0 0; font-size: 10px; color: #7a5c3a; }
  .key { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 10px; }
  .comment { margin-top: 10px; border: 1px solid #d9c6b2; border-radius: 8px; padding: 6px 8px; min-height: 44px; }
  .comment .label { font-weight: 600; font-size: 11px; margin-bottom: 3px; }
  .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 34px; }
  .signatures div { border-top: 1px solid #1c0a04; padding-top: 4px; font-size: 10px; color: #7a5c3a; }
  footer { margin-top: 16px; font-size: 9px; color: #7a5c3a; text-align: center; }
</style></head><body>
${cards.map((card) => cardHtml(card, logoUrl)).join("\n")}
<script>window.addEventListener("load", function () { setTimeout(function () { window.print() }, 200) })</script>
</body></html>`
}
