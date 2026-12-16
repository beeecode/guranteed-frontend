import test from "node:test"
import assert from "node:assert/strict"
import { parseAdmissionCsv, parseCsvRows } from "./admissionCsv.ts"

test("CSV rows: quotes, commas in quotes, CRLF, BOM and blank lines", () => {
  assert.deepEqual(parseCsvRows('\uFEFFa,"b, c","d ""e"""\r\n\r\n1,2,3\n'), [["a", "b, c", 'd "e"'], [""], ["1", "2", "3"]])
})

test("admission numbers by header name, other columns ignored, formula guard removed", () => {
  const text = 'Name,Student ID,Class,Admission No\r\n"Eze, Ada",ss1-1001,SS1,GFMS/2026/0142\r\nBayo,SS1-1002,SS1,\r\nChidi,SS1-1003,SS1,\'-17\r\n,,,\r\nNo id,,SS1,X1'
  const { entries, problems } = parseAdmissionCsv(text)
  assert.deepEqual(entries, [
    { row: 2, student_id: "SS1-1001", admission_no: "GFMS/2026/0142" },
    { row: 3, student_id: "SS1-1002", admission_no: "" },
    { row: 4, student_id: "SS1-1003", admission_no: "-17" },
  ])
  assert.deepEqual(problems, ["Row 6: the student ID is empty."])
})

test("no header: first column is the student ID, second the admission number", () => {
  assert.deepEqual(parseAdmissionCsv("SS1-1001,A1\nSS1-1002,A2").entries.map((entry) => entry.admission_no), ["A1", "A2"])
  assert.deepEqual(parseAdmissionCsv("Student ID,Name\nSS1-1001,Ada").problems, ['The first row must name both columns: "Student ID" and "Admission No".'])
  assert.deepEqual(parseAdmissionCsv("").problems, ["The file is empty."])
})
