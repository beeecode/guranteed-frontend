"use client"

/**
 * Admission numbers for many students at once, from a CSV (API migration 019, client decision
 * 2026-12-16). Administrators download a template listing every student (Student ID, Name,
 * Class, current Admission No), fill in the last column and upload it. The server checks
 * every row first and saves nothing when any row is wrong. CBT student IDs never change.
 */

import { useRef, useState } from "react"
import { Download, FileUp, LoaderCircle, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo } from "@/features/scores/ui"
import { parseAdmissionCsv, type AdmissionEntry } from "@/features/termResults/admissionCsv"

const MAX_ROWS = 1000
const NOT_READY = "Admission numbers are not switched on yet: the database update (migration 019) has not been applied."
const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`

interface ListedStudent { id: string; full_name: string; student_id: string; class_level?: { name: string } | null }

export function AdmissionNumbersImport({ onClose, onSaved }: { onClose: () => void; onSaved: (message: string) => void }) {
  const [entries, setEntries] = useState<AdmissionEntry[] | null>(null)
  const [fileName, setFileName] = useState("")
  const [problems, setProblems] = useState<string[]>([])
  const [busy, setBusy] = useState<"template" | "save" | null>(null)
  const [error, setError] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const downloadTemplate = async () => {
    setBusy("template"); setError("")
    try {
      const { students } = await bffClient.action<{ students: ListedStudent[] }>("admin-students-list")
      const rows = [["Student ID", "Name", "Class", "Admission No"], ...[...students].sort((a, b) => a.student_id.localeCompare(b.student_id)).map((student) => [student.student_id, student.full_name, student.class_level?.name ?? "", ""])]
      const blob = new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url; link.download = "admission-numbers.csv"; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) { setError(errorInfo(reason, "The student list could not be loaded.").message) }
    finally { setBusy(null) }
  }

  const readFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ""
    if (!file) return
    setError(""); setEntries(null); setProblems([]); setFileName(file.name)
    if (file.size > 2 * 1024 * 1024) { setProblems(["The file is larger than 2 MB. Is it the right file?"]); return }
    const parsed = parseAdmissionCsv(await file.text())
    if (parsed.entries.length > MAX_ROWS) { setProblems([`The file has ${parsed.entries.length} rows; upload at most ${MAX_ROWS} at a time.`]); return }
    setProblems(parsed.problems)
    setEntries(parsed.entries)
  }

  const save = async () => {
    if (!entries?.length) return
    setBusy("save"); setError("")
    try {
      const result = await bffClient.action<{ saved: number }>("admin-admission-numbers-save", { payload: { entries: entries.map(({ student_id, admission_no }) => ({ student_id, admission_no })) } })
      onSaved(`Admission numbers saved for ${result.saved} student${result.saved === 1 ? "" : "s"}.`)
    } catch (reason) {
      const info = errorInfo(reason, "The admission numbers could not be saved.", NOT_READY)
      const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
      // The server numbers list entries from 1; show the spreadsheet rows instead,
      // including in "is also on row N".
      const sheetRow = (listRow: string) => String(entries[Number(listRow) - 1]?.row ?? listRow)
      const lines = details.map((item) => {
        const match = /^entries\[(\d+)\]/.exec(item.field ?? "")
        const entry = match ? entries[Number(match[1])] : undefined
        const issue = String(item.issue ?? "invalid").replace(/^row \d+: /, "").replace(/\bon row (\d+)/g, (_, n: string) => `on row ${sheetRow(n)}`)
        return entry ? `Row ${entry.row}: ${issue}` : String(item.issue ?? "")
      }).filter(Boolean)
      setError(info.message)
      setProblems(lines)
    } finally { setBusy(null) }
  }

  const setting = entries?.filter((entry) => entry.admission_no).length ?? 0
  const clearing = (entries?.length ?? 0) - setting

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
          <div>
            <h2 className="font-heading text-xl font-700 text-gray-900">Admission numbers</h2>
            <p className="mt-1 text-sm text-gray-500">Printed on report sheets. Student IDs used to sign in to the CBT do not change.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-gray-400 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 p-6 text-sm">
          <ol className="list-decimal space-y-1.5 pl-5 text-gray-600">
            <li>Download the list of students.</li>
            <li>Fill in the <strong>Admission No</strong> column (leave a cell empty to clear a number). Keep the Student ID column as it is.</li>
            <li>Save it as CSV and upload it here.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void downloadTemplate()} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl border border-[#D9C6B2] px-4 py-2.5 text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {busy === "template" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download student list
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void readFile(event.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl border border-[#D9C6B2] px-4 py-2.5 text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              <FileUp className="h-4 w-4" /> Choose CSV file
            </button>
          </div>
          {fileName ? <p className="text-xs text-gray-500">File: <span className="font-medium text-gray-700">{fileName}</span>{entries ? ` · ${entries.length} student row${entries.length === 1 ? "" : "s"} (${setting} to set${clearing ? `, ${clearing} to clear` : ""})` : ""}</p> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {problems.length ? (
            <div className="max-h-48 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {problems.slice(0, 50).map((line) => <div key={line}>{line}</div>)}
              {problems.length > 50 ? <div>…and {problems.length - 50} more.</div> : null}
            </div>
          ) : null}
          {clearing > 0 && !error ? <p className="text-xs text-amber-700">{clearing} row{clearing === 1 ? " has" : "s have"} an empty admission number: any number those students already have will be cleared.</p> : null}
          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
            <button type="button" onClick={onClose} disabled={busy === "save"} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">Close</button>
            <button type="button" onClick={() => void save()} disabled={busy !== null || !entries?.length || problems.length > 0} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-50">
              {busy === "save" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} Save admission numbers
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
