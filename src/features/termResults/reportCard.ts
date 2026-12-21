/**
 * Term report cards (API migrations 017–019): pure helpers shared by the broadsheet
 * (admin and class teacher) and the student's own report sheet. Everything printed comes
 * from the server — totals, grades and averages are shown as given, never recalculated (the
 * average is only re-expressed as a percentage, and a subject's CA scores are added up for
 * the "A+B" column). The printed sheet follows the school's paper Report Sheet (client
 * decision 2026-12-16): deep blue, admission number and passport photo. Subject positions
 * print when the sheet has them (staff copies); the student's own copy has none, so the
 * column is left out there. The sheet fills the A4 page (client 2026-12-21).
 * Unit-tested in reportCard.test.ts.
 */

import type { Broadsheet, ClassLevelRef, GradeBand, PersonRef, RatingLevel, RatingTrait, ReportComponent, ReportSettings, ReportStudent, ReportTerm, SheetSignatures, StudentReport, SubjectStat } from "./types.ts"

export interface ReportCard {
  term: ReportTerm
  class_level: ClassLevelRef
  components: ReportComponent[]
  grade_scale: GradeBand[]
  max_total: number
  /** Subjects the student has a result in, with class statistics. */
  subjects: SubjectStat[]
  /** Number of students ranked in the class for this term. */
  class_size: number
  class_average: number | null
  class_teacher: PersonRef | null
  settings: ReportSettings
  rating_traits: RatingTrait[]
  rating_scale: RatingLevel[]
  student: ReportStudent
  /** Passport photo (JPEG data URL) or null for an empty photo box. */
  photo: string | null
  /** Migration 021: signatures and the school stamp (null or missing images print empty lines). */
  signatures: SheetSignatures | null
}

export const SCHOOL_NAME = "Guaranteed Future Model School"
export const SCHOOL_ADDRESS = "Similoluwa, Ado-Ekiti, Ekiti State"
export const SCHOOL_PHONES = "08060715577, 09081212232"
export const SCHOOL_MOTTO = "GFMS… Ever to Lead"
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

export function reportCardFromBroadsheet(sheet: Broadsheet, student: ReportStudent, photo: string | null = null, signatures: SheetSignatures | null = null): ReportCard {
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
    photo,
    signatures,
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
    photo: report.student.photo ?? null,
    signatures: report.signatures ?? null,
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
  /** Migration 019 (0 until it is applied). */
  missingAdmissionNumbers: number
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
    missingAdmissionNumbers: sheet.profiles_ready ? withResults.filter((student) => !student.admission_no).length : 0,
  }
}

export function releaseWarnings(check: ReleaseCheck) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  const list: string[] = []
  if (check.incompleteResults) list.push(`${plural(check.incompleteResults, "subject result has", "subject results have")} a score column still empty`)
  if (check.studentsWithoutScores) list.push(`${plural(check.studentsWithoutScores, "student has", "students have")} no scores this term and will get no report card`)
  if (check.missingClassTeacherComments) list.push(`${plural(check.missingClassTeacherComments, "report card has", "report cards have")} no class teacher's comment`)
  if (check.missingPrincipalComments) list.push(`${plural(check.missingPrincipalComments, "report card has", "report cards have")} no head teacher's comment`)
  if (check.schoolDaysNotSet) list.push("the number of school days opened is not set for this term")
  if (check.missingAttendance) list.push(`${plural(check.missingAttendance, "report card has", "report cards have")} no days present`)
  if (check.incompleteRatings) list.push(`${plural(check.incompleteRatings, "report card has", "report cards have")} behaviour or practical skills ratings missing`)
  if (check.nextTermNotSet) list.push("the next term date is not set")
  if (check.missingAdmissionNumbers) list.push(`${plural(check.missingAdmissionNumbers, "student has", "students have")} no admission number (Students → student details)`)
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

// --- printable report sheets (the school's paper "Report Sheet" layout) --------------------

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string))
/** Only our own JPEG/PNG data URLs or http(s) URLs are put in an <img src>. */
const safeImage = (value: string | null | undefined) => (value && /^(data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+|https?:\/\/[^\s"'<>]+)$/.test(value) ? value : null)
const LETTERS = "abcdefghijklmnopqrstuvwxyz"
/** Sheets with this many subjects or fewer print in larger type (see the .roomy styles). */
export const ROOMY_SUBJECTS = 18
/** Short subject lists are ruled down to this many rows, so the rows stretched to fill the page stay a normal height. */
export const MIN_SUBJECT_ROWS = 6

/** "A = (Excellent) 70 – 100" for each band, highest first. */
export function gradeKeyLines(scale: GradeBand[]) {
  return [...scale].sort((a, b) => b.min_score - a.min_score).map((band, index, list) => {
    const previous = list[index - 1]
    const upper = !previous ? 100 : previous.min_score - (Number.isInteger(previous.min_score) && Number.isInteger(band.min_score) ? 1 : 0.01)
    return `${band.grade} = (${band.remark}) ${band.min_score} – ${formatScore(upper)}`
  })
}

/** Sum of the recorded scores in the CA (non-exam) columns, or null when none is recorded. */
export function caTotal(scores: Record<string, number>, components: ReportComponent[]) {
  const values = components.filter((component) => !component.is_exam).map((component) => scores[component.id]).filter((value): value is number => typeof value === "number" && Number.isFinite(value))
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100 : null
}

function ratingsTable(title: string, traits: RatingTrait[], ratings: Record<string, number>) {
  const head = `<tr><th class="trait">${escapeHtml(title)}</th><th class="rating">RATING</th></tr>`
  const rows = traits.map((trait) => `<tr><td class="trait">${escapeHtml(trait.label)}</td><td class="rating">${ratings[trait.key] ?? ""}</td></tr>`).join("")
  return `<table class="ratings"><thead>${head}</thead><tbody>${rows}</tbody></table>`
}

function cardHtml(card: ReportCard, logoUrl: string) {
  const { student, settings } = card
  const columns = [...card.components].sort((a, b) => a.sort_order - b.sort_order)
  const caColumns = columns.filter((column) => !column.is_exam)
  const showCaTotal = caColumns.length >= 2
  const letter = (index: number) => LETTERS[index] ?? ""
  const caLetters = caColumns.map((column) => letter(columns.indexOf(column)).toUpperCase()).join("+")
  // The API leaves positions out of the student's own report: no column of dashes then.
  const showPosition = card.subjects.some((subject) => typeof student.subjects[subject.id]?.position === "number")
  const anyIncomplete = card.subjects.some((subject) => student.subjects[subject.id] && !student.subjects[subject.id]!.complete)
  const absent = daysAbsent(settings.school_days, student.days_present)
  const nextTerm = formatTermDate(settings.next_term_begins)
  const behaviour = card.rating_traits.filter((trait) => trait.group === "behaviour")
  const skills = card.rating_traits.filter((trait) => trait.group === "skills")
  const possible = student.subject_count * card.max_total
  const percent = averagePercent(student.average, card.max_total)
  const photo = safeImage(card.photo)
  const signed = (image: string | null | undefined, className: string) => {
    const safe = safeImage(image)
    return safe ? `<img class="${className}" src="${escapeHtml(safe)}" alt="">` : ""
  }
  const stamp = signed(card.signatures?.school_stamp, "stamp-image")
  const value = (text: unknown, empty = "") => (text === null || text === undefined || text === "" ? empty : escapeHtml(text))

  const heads = [
    ...columns.map((column, index) => `<th><span class="letter">(${letter(index)})</span>${escapeHtml(column.name)}<span class="max">${escapeHtml(column.max_score)}</span></th>`),
    ...(showCaTotal ? [`<th><span class="letter">(${letter(columns.length)})</span>${escapeHtml(caLetters)}<span class="max">CA total</span></th>`] : []),
    `<th><span class="letter">(${letter(columns.length + (showCaTotal ? 1 : 0))})</span>Total Score<span class="max">${escapeHtml(card.max_total)}</span></th>`,
    `<th>Grade</th>`,
    `<th class="remark">Teacher&apos;s Remark</th>`,
    ...(showPosition ? [`<th>Position</th>`] : []),
  ].join("")
  const columnCount = 1 + columns.length + (showCaTotal ? 1 : 0) + 3 + (showPosition ? 1 : 0)
  const rows = card.subjects.length
    ? card.subjects.map((subject) => {
      const result = student.subjects[subject.id]!
      return `<tr>
        <td class="subject">${escapeHtml(subject.name)}</td>
        ${columns.map((column) => `<td>${escapeHtml(formatScore(result.scores[column.id]))}</td>`).join("")}
        ${showCaTotal ? `<td>${escapeHtml(formatScore(caTotal(result.scores, columns)))}</td>` : ""}
        <td><strong>${escapeHtml(formatScore(result.total))}</strong>${result.complete ? "" : "*"}</td>
        <td><strong>${value(result.grade, DASH)}</strong></td>
        <td class="remark">${value(result.remark, DASH)}</td>
        ${showPosition ? `<td>${escapeHtml(ordinal(result.position))}</td>` : ""}
      </tr>`
    }).join("")
    : `<tr><td colspan="${columnCount}" class="empty">No scores recorded this term.</td></tr>`
  const blankRows = `<tr class="blank">${"<td>&nbsp;</td>".repeat(columnCount)}</tr>`.repeat(Math.max(0, MIN_SUBJECT_ROWS - Math.max(1, card.subjects.length)))

  const field = (label: string, content: string, wide = false) => `<div class="field${wide ? " wide" : ""}"><span class="label">${label}</span><span class="value">${content}</span></div>`
  const ratingKey = card.rating_scale.map((level) => `${level.value} ${level.label}`).join("  •  ")

  return `<section class="card${card.subjects.length <= ROOMY_SUBJECTS ? " roomy" : ""}">
<div class="bar"></div>
<header>
  <img class="logo" src="${escapeHtml(logoUrl)}" alt="">
  <div class="heading">
    <h1>${escapeHtml(SCHOOL_NAME.toUpperCase())}</h1>
    <div class="address">${escapeHtml(SCHOOL_ADDRESS.toUpperCase())}</div>
    <div class="phones">TEL: ${escapeHtml(SCHOOL_PHONES)}</div>
    <div class="motto">MOTTO: ${escapeHtml(SCHOOL_MOTTO.toUpperCase())}</div>
  </div>
  <div class="photo">${photo ? `<img src="${escapeHtml(photo)}" alt="">` : "<span>PASSPORT</span>"}</div>
</header>
<h2>REPORT SHEET</h2>
<div class="details">
  <div class="line">${field("NAME OF STUDENT:", `<strong>${escapeHtml(student.full_name.toUpperCase())}</strong>`, true)}${field("CLASS:", value(card.class_level.name.toUpperCase()))}</div>
  <div class="line">${field("ADMISSION NO.:", value(student.admission_no))}${field("TERM:", value(card.term.name.replace(/\s*term$/i, "").toUpperCase()))}${field("SESSION:", value(card.term.session_name))}</div>
  <div class="line">${field("TOTAL MARKS OBTAINABLE:", value(possible || null))}${field("TOTAL MARKS OBTAINED:", escapeHtml(formatScore(student.total)))}${field("AVERAGE:", escapeHtml(percent))}</div>
  <div class="line">${field("SCHOOL DAYS OPENED:", value(settings.school_days))}${field("DAYS PRESENT:", value(student.days_present))}${field("DAYS ABSENT:", value(absent))}</div>
</div>
<h3>COGNITIVE ABILITY</h3>
<table class="scores">
  <thead><tr><th class="subject">SUBJECTS</th>${heads}</tr></thead>
  <tbody>${rows}${blankRows}</tbody>
</table>
${anyIncomplete ? '<p class="note">* Not every score was recorded for this subject; the total is of the scores recorded.</p>' : ""}
<div class="lower">
  <div class="analysis"><div class="title">RESULT ANALYSES</div>${gradeKeyLines(card.grade_scale).map((line) => `<div>${escapeHtml(line)}</div>`).join("")}</div>
  ${behaviour.length ? ratingsTable("BEHAVIOUR & ATTITUDE", behaviour, student.ratings ?? {}) : ""}
  ${skills.length ? ratingsTable("PRACTICAL SKILLS", skills, student.ratings ?? {}) : ""}
</div>
${ratingKey ? `<p class="rating-key"><strong>Ratings:</strong> ${escapeHtml(ratingKey)}</p>` : ""}
<div class="summary">
  <div class="row"><span class="label">Overall Percentage:</span><span class="fill">${escapeHtml(percent)}</span><span class="label">Overall Grade:</span><span class="fill">${value(student.grade, DASH)}${student.remark ? ` (${escapeHtml(student.remark)})` : ""}</span></div>
  <div class="row"><span class="label">Class Teacher&apos;s Comment:</span><span class="fill comment">${value(student.class_teacher_comment)}</span></div>
  <div class="row"><span class="label">Head Teacher&apos;s Comment:</span><span class="fill comment">${value(student.principal_comment)}</span></div>
  <div class="signatures">
    <div class="signature"><span class="label">Class Teacher&apos;s Signature:</span><span class="line">${signed(card.signatures?.class_teacher, "sign-image")}${card.class_teacher ? `<span class="who">${escapeHtml(card.class_teacher.full_name)}</span>` : ""}</span></div>
    <div class="signature"><span class="label">Head Teacher&apos;s Signature:</span><span class="line">${signed(card.signatures?.head_teacher, "sign-image")}</span></div>
  </div>
  <div class="row"><span class="label">Next Term Begins:</span><span class="fill">${nextTerm ? escapeHtml(nextTerm) : ""}</span><span class="label">School Stamp:</span><span class="fill stamp${stamp ? " has-image" : ""}">${stamp}</span></div>
</div>
<div class="bar bottom"></div>
</section>`
}

/** One A4 page per student. Used for a single student and for a whole class. */
export function buildReportCardsHtml(cards: ReportCard[], logoUrl: string, title = "Report sheets") {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  /* No page margin: browsers then print no page address, title or date on the sheet. */
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 10.5px; background: #e5e7eb; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .card { width: 210mm; min-height: 296mm; margin: 0 auto 8mm; padding: 7mm 9mm 6mm; background: #fff; display: flex; flex-direction: column; page-break-after: always; break-after: page; }
  .card:last-child { page-break-after: auto; break-after: auto; }
  @media print { body { background: #fff; } .card { margin: 0; } }
  .bar { height: 5mm; background: #0b2a6f; margin: 0 -9mm 3mm; }
  .bar.bottom { margin: 0 -9mm; }
  /* Client 2026-12-21: the sheet fills the A4 page. Space left over by a short subject list
     is shared out: most to the subject rows, the rest to the ratings and the comments box.
     A long list simply leaves no space to share, so the sheet stays one page as before. */
  .card > .scores { flex: 6 1 auto; }
  .card > .lower { flex: 2 1 auto; }
  .card > .summary { flex: 3 1 auto; display: flex; flex-direction: column; justify-content: space-evenly; gap: 4px; }
  header { display: flex; align-items: center; gap: 10px; }
  header .logo { width: 27mm; height: 27mm; object-fit: contain; }
  .heading { flex: 1; text-align: center; }
  /* Client 2026-12-17: the school name stays on one line. */
  h1 { margin: 0; font-family: "Arial Black", "Arial Bold", Arial, sans-serif; font-size: 21px; line-height: 1.05; color: #0b2a6f; letter-spacing: 0; white-space: nowrap; }
  .address, .phones { font-weight: 700; font-size: 12px; margin-top: 2px; }
  .motto { display: inline-block; margin-top: 3px; padding: 1px 10px; border-radius: 10px; background: #0b2a6f; color: #fff; font-size: 10px; font-weight: 700; font-style: italic; }
  .photo { width: 26mm; height: 31mm; border: 1.5px solid #0b2a6f; display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 9px; font-weight: 700; overflow: hidden; }
  .photo img { width: 100%; height: 100%; object-fit: cover; }
  h2 { margin: 3px 0 4px; text-align: center; font-family: "Arial Black", "Arial Bold", Arial, sans-serif; font-size: 22px; color: #0b2a6f; letter-spacing: .06em; }
  .details { display: flex; flex-direction: column; gap: 3px; }
  .line { display: flex; gap: 4px; }
  .field { flex: 1; display: flex; border: 1px solid #0b2a6f; min-height: 18px; }
  .field.wide { flex: 2.4; }
  .field .label { background: #0b2a6f; color: #fff; font-weight: 700; font-size: 9px; padding: 3px 5px; white-space: nowrap; display: flex; align-items: center; }
  .field .value { flex: 1; padding: 2px 6px; display: flex; align-items: center; font-size: 11px; font-weight: 700; }
  h3 { margin: 6px 0 3px; font-size: 13px; color: #0b2a6f; letter-spacing: .03em; }
  table { border-collapse: collapse; }
  .scores { width: 100%; }
  .scores th, .scores td { border: 1px solid #0b2a6f; padding: 2.5px 3px; text-align: center; }
  .scores th { background: #e8eefb; color: #0b2a6f; font-size: 8.5px; line-height: 1.15; font-weight: 700; vertical-align: bottom; }
  .scores th .letter { display: block; font-weight: 400; }
  .scores th .max { display: block; font-weight: 400; color: #334155; }
  .scores th.subject { font-size: 11px; vertical-align: middle; text-align: left; padding-left: 6px; }
  .scores td { font-size: 10.5px; }
  .scores td.subject { text-align: left; padding-left: 6px; font-weight: 700; width: 30%; }
  .scores td.remark, .scores th.remark { width: 14%; }
  .scores td.empty { color: #64748b; padding: 10px; }
  .note { margin: 2px 0 0; font-size: 8.5px; color: #475569; }
  .lower { display: grid; grid-template-columns: 1fr 1.55fr 1.55fr; gap: 6px; margin-top: 7px; align-items: stretch; }
  .lower .ratings { height: 100%; }
  .lower .title { font-weight: 700; text-decoration: underline; margin-bottom: 3px; font-size: 9.5px; color: #0b2a6f; }
  .analysis div, .key div { font-size: 8.8px; line-height: 1.45; }
  .key { border: 1.5px solid #0b2a6f; padding: 4px 5px; }
  .key .title { text-decoration: none; background: #0b2a6f; color: #fff; padding: 2px 4px; margin: -4px -5px 4px; text-align: center; }
  .ratings { width: 100%; }
  .ratings th, .ratings td { border: 1px solid #b9c7bf; font-size: 8.5px; padding: 1.5px 3px; }
  .ratings th { background: #0b2a6f; color: #fff; text-align: center; }
  .ratings .trait { text-align: left; }
  .ratings .rating { width: 16mm; text-align: center; font-weight: 700; }
  .rating-key { margin: 4px 0 0; text-align: center; font-size: 8.5px; }
  .summary { margin-top: 8px; background: #fdf6c3; border: 1px solid #e3d77a; padding: 9px 8px 10px; }
  .summary .row { display: flex; align-items: flex-end; gap: 6px; margin: 0; }
  .summary .label { font-weight: 700; white-space: nowrap; font-size: 10.5px; }
  .summary .fill { flex: 1; border-bottom: 1px dotted #0f172a; min-height: 14px; font-family: Georgia, "Times New Roman", serif; font-style: italic; font-size: 11px; padding: 0 4px; }
  .summary .fill.stamp { flex: 0 0 40mm; min-height: 22px; }
  /* Client 2026-12-19: both signatures side by side on a line of their own. */
  .summary .signatures { display: flex; gap: 10mm; margin: 4px 0 6px; }
  .summary .signature { flex: 1; display: flex; align-items: flex-end; gap: 6px; min-width: 0; }
  .summary .signature .line { position: relative; flex: 1; height: 10mm; min-width: 0; border-bottom: 1px dotted #0f172a; }
  /* Drawn signatures are normalised to 3:1. Reserve the same shape in print so they cannot
     collapse into a narrow mark or spill over the label and teacher name. */
  .summary .signature .sign-image { position: absolute; inset: 0 2mm 1px; width: calc(100% - 4mm); height: calc(100% - 1px); object-fit: contain; object-position: center bottom; }
  .summary .fill.stamp.has-image { position: relative; min-height: 20mm; border-bottom: 0; }
  .summary .fill.stamp .stamp-image { position: absolute; inset: 0; margin: auto; max-width: 100%; max-height: 100%; object-fit: contain; }
  /* Up to ROOMY_SUBJECTS subjects there is room for larger print (checked on one A4 page with
     18 subjects; the compact sizes above fit 22). */
  .roomy .scores th { font-size: 9px; }
  .roomy .scores th.subject, .roomy .scores td { font-size: 12px; }
  .roomy .analysis div { font-size: 10px; line-height: 1.5; }
  .roomy .lower .title { font-size: 10.5px; }
  .roomy .ratings th, .roomy .ratings td { font-size: 10px; padding: 1.5px 4px; }
  .roomy .rating-key { font-size: 9.5px; }
  .roomy .summary .label { font-size: 11.5px; }
  .roomy .summary .fill { font-size: 12.5px; }
  .roomy .summary .signature .who { font-size: 9.5px; }
  .summary .signature .who { position: absolute; top: 100%; right: 0; margin-top: 1px; font-size: 8.5px; color: #334155; white-space: nowrap; }
</style></head><body>
${cards.map((card) => cardHtml(card, logoUrl)).join("\n")}
<script>window.addEventListener("load", function () { setTimeout(function () { window.print() }, 300) })</script>
</body></html>`
}
