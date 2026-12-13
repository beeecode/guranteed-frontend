"use client"

/**
 * The class broadsheet: one row per student with each subject's total and grade, the overall
 * total, average, grade and position, and per-subject class statistics in the footer.
 * Everything is computed by the server.
 */

import { Printer } from "lucide-react"
import { formatScore, ordinal } from "./reportCard"
import type { Broadsheet, ReportStudent } from "./types"

export function BroadsheetTable({ sheet, onPrint }: { sheet: Broadsheet; onPrint: (student: ReportStudent) => void }) {
  const students = [...sheet.students].sort((a, b) => (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) || a.full_name.localeCompare(b.full_name))
  const incomplete = sheet.students.some((student) => Object.values(student.subjects).some((result) => !result.complete))
  const stat = (label: string, pick: (subject: Broadsheet["subjects"][number]) => number | null) => (
    <tr className="bg-[#F9F5F1] text-xs text-gray-600">
      <td className="sticky left-0 z-10 bg-[#F9F5F1] px-3 py-2" />
      <td className="sticky left-12 z-10 bg-[#F9F5F1] px-3 py-2 font-semibold">{label}</td>
      {sheet.subjects.map((subject) => <td key={subject.id} className="px-3 py-2 text-center tabular-nums">{formatScore(pick(subject))}</td>)}
      <td colSpan={5} />
    </tr>
  )

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-3xl bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="sticky left-0 z-10 w-12 bg-white px-3 py-3">Pos</th>
              <th className="sticky left-12 z-10 min-w-[180px] bg-white px-3 py-3">Student</th>
              {sheet.subjects.map((subject) => <th key={subject.id} className="min-w-[84px] px-3 py-3 text-center" title={subject.name}><span className="line-clamp-2 normal-case">{subject.name}</span></th>)}
              <th className="px-3 py-3 text-right">Total</th>
              <th className="px-3 py-3 text-right">Average</th>
              <th className="px-3 py-3 text-center">Grade</th>
              <th className="px-3 py-3">Remark</th>
              <th className="px-3 py-3"><span className="sr-only">Print</span></th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <tr key={student.id} className="border-b border-gray-50 hover:bg-[#FFFBF7]">
                <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold tabular-nums text-gray-900">{ordinal(student.position)}</td>
                <td className="sticky left-12 z-10 bg-white px-3 py-2.5">
                  <div className="font-medium text-gray-900">{student.full_name}</div>
                  <div className="text-xs text-gray-400">{student.student_id ?? ""}{student.in_class ? "" : <span className="ml-1 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">Left class</span>}</div>
                </td>
                {sheet.subjects.map((subject) => {
                  const result = student.subjects[subject.id]
                  return (
                    <td key={subject.id} className="px-3 py-2.5 text-center tabular-nums">
                      {result ? (
                        <span title={`${subject.name}: ${formatScore(result.total)} / ${sheet.max_total}, ${ordinal(result.position)} in subject${result.complete ? "" : " (some scores not entered)"}`}>
                          <span className={result.complete ? "text-gray-900" : "text-amber-700"}>{formatScore(result.total)}{result.complete ? "" : "*"}</span>
                          <span className="ml-1 text-xs font-semibold text-[#8B0000]">{result.grade ?? ""}</span>
                        </span>
                      ) : <span className="text-gray-300">{"—"}</span>}
                    </td>
                  )
                })}
                <td className="px-3 py-2.5 text-right tabular-nums">{formatScore(student.total)}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatScore(student.average)}</td>
                <td className="px-3 py-2.5 text-center font-semibold text-[#8B0000]">{student.grade ?? "—"}</td>
                <td className="px-3 py-2.5 text-gray-600">{student.remark ?? (student.subject_count ? "" : "No scores")}</td>
                <td className="px-3 py-2.5 text-right">
                  {student.subject_count > 0 ? (
                    <button type="button" onClick={() => onPrint(student)} aria-label={`Print ${student.full_name}'s report card`} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><Printer className="h-4 w-4" /></button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {stat("Subject average", (subject) => subject.average)}
            {stat("Highest", (subject) => subject.highest)}
            {stat("Lowest", (subject) => subject.lowest)}
          </tfoot>
        </table>
      </div>
      <p className="px-2 text-xs text-gray-500">
        Subject totals are out of {sheet.max_total}. The average is over the subjects a student has scores in; positions share a place on equal averages (1st, 2nd, 2nd, 4th).
        {incomplete ? " * A score column is still empty for this subject." : ""}
      </p>
    </div>
  )
}
