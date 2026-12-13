/**
 * Score sheet model (teacher score entry, API migration 016). Pure functions only, so the
 * rules the grid follows — what counts as a valid score, which cells changed, how a CBT
 * import fills the grid — are unit-tested (sheetModel.test.ts) and shared by the teacher
 * and admin screens.
 */

export interface ScoreComponent { id: number; code: string; name: string; max_score: number; sort_order: number; is_exam: boolean }
export interface SheetStudent { id: string; full_name: string; student_id: string | null; in_class: boolean; scores: Record<string, number>; total: number | null; complete: boolean }
export interface SheetTerm { id: number; name: string; term_number: number; is_current: boolean; session_name: string | null }
export interface Sheet {
  term: SheetTerm
  class_level: { id: number; code: string; name: string }
  subject: { id: number; name: string }
  components: ScoreComponent[]
  max_total: number
  students: SheetStudent[]
  last_updated: string | null
  can_edit: boolean
  locked_reason: string | null
}
export interface SaveEntry { student_id: string; component_id: number; score: number | null }
export interface CbtPreviewRow { student_id: string; full_name: string; student_code: string | null; status: "ok" | "not_taken" | "pending_marking" | "no_maximum"; raw_score: number | null; raw_max: number | null; scaled: number | null }

export type CellValues = Record<string, string>
export const cellKey = (studentId: string, componentId: number) => `${studentId}:${componentId}`

/** Shows 17.5 as "17.5" and 18 as "18" (never "18.00"). */
export const formatScore = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? "" : String(Math.round(value * 100) / 100))

/** The cell values as the server holds them. */
export function initialValues(sheet: Pick<Sheet, "students" | "components">): CellValues {
  const values: CellValues = {}
  for (const student of sheet.students) {
    for (const component of sheet.components) values[cellKey(student.id, component.id)] = formatScore(student.scores[String(component.id)])
  }
  return values
}

/** Only digits and one decimal point may be typed (teachers on phones get a number pad). */
export const sanitizeInput = (text: string) => {
  const cleaned = text.replace(/,/g, ".").replace(/[^0-9.]/g, "")
  const [whole, ...rest] = cleaned.split(".")
  return (rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole).slice(0, 6)
}

/** `null` when the cell is valid (empty means "no score"); otherwise what is wrong with it. */
export function cellError(text: string, max: number): string | null {
  const trimmed = text.trim()
  if (trimmed === "") return null
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(trimmed)) return "Enter a number"
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0) return "Enter a number"
  if (value > max) return `Maximum is ${max}`
  return null
}

const normalized = (text: string | undefined) => {
  const trimmed = (text ?? "").trim()
  if (trimmed === "") return ""
  const value = Number(trimmed)
  return Number.isFinite(value) ? formatScore(value) : trimmed
}

/** Cells whose value differs from the server copy (17.50 and 17.5 are the same score). */
export function changedKeys(values: CellValues, original: CellValues): string[] {
  return Object.keys(values).filter((key) => normalized(values[key]) !== normalized(original[key]))
}

/** Every invalid cell, keyed like the values. */
export function invalidCells(values: CellValues, components: ScoreComponent[]): Record<string, string> {
  const maxById = new Map(components.map((component) => [String(component.id), Number(component.max_score)]))
  const errors: Record<string, string> = {}
  for (const [key, text] of Object.entries(values)) {
    const max = maxById.get(key.split(":")[1] ?? "")
    if (max === undefined) continue
    const problem = cellError(text, max)
    if (problem) errors[key] = problem
  }
  return errors
}

/** The PUT /api/scores/sheet entries for the changed cells; an emptied cell clears the score. */
export function buildEntries(values: CellValues, original: CellValues): SaveEntry[] {
  return changedKeys(values, original).map((key) => {
    const [studentId, componentId] = key.split(":")
    const text = (values[key] ?? "").trim()
    return { student_id: studentId ?? "", component_id: Number(componentId), score: text === "" ? null : Math.round(Number(text) * 100) / 100 }
  })
}

/** Row total of the cells as currently typed (invalid cells are left out). */
export function rowTotal(values: CellValues, studentId: string, components: ScoreComponent[]): { total: number | null; filled: number } {
  let total = 0
  let filled = 0
  for (const component of components) {
    const text = (values[cellKey(studentId, component.id)] ?? "").trim()
    if (text === "" || cellError(text, Number(component.max_score))) continue
    total += Number(text)
    filled += 1
  }
  return { total: filled ? Math.round(total * 100) / 100 : null, filled }
}

/**
 * Places CBT preview scores into one column. Only students with a usable score change;
 * with `onlyEmpty`, cells that already hold a score are kept. Returns how many changed.
 */
export function applyCbtScores(values: CellValues, rows: CbtPreviewRow[], componentId: number, onlyEmpty: boolean): { values: CellValues; applied: number; skipped: number } {
  const next = { ...values }
  let applied = 0
  let skipped = 0
  for (const row of rows) {
    if (row.status !== "ok" || row.scaled === null) continue
    const key = cellKey(row.student_id, componentId)
    if (!(key in next)) continue
    if (onlyEmpty && (next[key] ?? "").trim() !== "") { skipped += 1; continue }
    const text = formatScore(row.scaled)
    if (next[key] !== text) applied += 1
    next[key] = text
  }
  return { values: next, applied, skipped }
}

/** Maps the server's `entries[i]` validation details back to cells (same order as sent). */
export function detailsToCells(details: unknown, entries: SaveEntry[]): Record<string, string> {
  const cells: Record<string, string> = {}
  if (!Array.isArray(details)) return cells
  for (const item of details as Array<{ field?: unknown; issue?: unknown }>) {
    const match = /^entries\[(\d+)\]$/.exec(String(item?.field ?? ""))
    const entry = match ? entries[Number(match[1])] : undefined
    if (entry) cells[cellKey(entry.student_id, entry.component_id)] = String(item.issue ?? "Check this score")
  }
  return cells
}
