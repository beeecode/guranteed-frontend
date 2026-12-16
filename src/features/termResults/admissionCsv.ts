/**
 * Admission numbers from a CSV (API migration 019): reads "Student ID" and "Admission No"
 * columns (other columns, such as Name and Class, are ignored). Without a recognisable header
 * the first column is the student ID and the second the admission number. Quoted cells,
 * commas inside quotes, a UTF-8 byte-order mark and spreadsheet formula guards (a leading ')
 * are handled. The server checks every row again before saving anything.
 */

export interface AdmissionEntry { row: number; student_id: string; admission_no: string }

/** Splits CSV text into rows of cells (RFC 4180 quoting); blank lines are kept so row numbers match the spreadsheet. */
export function parseCsvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const source = text.replace(/^\uFEFF/, "")
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index += 1 }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === "") quoted = true
    else if (char === ",") { row.push(cell); cell = "" }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1
      row.push(cell); rows.push(row); row = []; cell = ""
    } else cell += char
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row) }
  return rows
}

const clean = (value: string | undefined) => String(value ?? "").trim().replace(/^'(?=[=+\-@])/, "").replace(/\s+/g, " ")
const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "")

export function parseAdmissionCsv(text: string): { entries: AdmissionEntry[]; problems: string[] } {
  const rows = parseCsvRows(text)
  const problems: string[] = []
  const blank = (cells: string[]) => cells.every((value) => value.trim() === "")
  const first = rows.findIndex((cells) => !blank(cells))
  if (first < 0) return { entries: [], problems: ["The file is empty."] }
  const header = rows[first]!.map(headerKey)
  let idColumn = header.findIndex((key) => ["studentid", "cbtid", "loginid", "id"].includes(key))
  let numberColumn = header.findIndex((key) => key.startsWith("admission"))
  const hasHeader = idColumn >= 0 || numberColumn >= 0
  if (hasHeader && (idColumn < 0 || numberColumn < 0)) {
    return { entries: [], problems: ['The first row must name both columns: "Student ID" and "Admission No".'] }
  }
  if (!hasHeader) { idColumn = 0; numberColumn = 1 }
  const entries: AdmissionEntry[] = []
  rows.forEach((cells, index) => {
    if (index < first + (hasHeader ? 1 : 0) || blank(cells)) return
    const row = index + 1
    const studentId = clean(cells[idColumn]).toUpperCase()
    if (!studentId) { problems.push(`Row ${row}: the student ID is empty.`); return }
    entries.push({ row, student_id: studentId, admission_no: clean(cells[numberColumn]) })
  })
  if (!entries.length && !problems.length) problems.push("The file has no student rows.")
  return { entries, problems }
}
