"use client"

/**
 * Import CBT scores into one score column: pick the column and the CBT exam, preview each
 * student's score scaled to the column maximum, then place the scores in the sheet. Nothing
 * is saved here; the teacher reviews the sheet and presses Save.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { Download, FileQuestion, LoaderCircle, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import type { CbtPreviewRow, ScoreComponent } from "./sheetModel"
import { Notice, errorInfo, type ErrorInfo } from "./ui"

interface CbtExam { id: number; title: string; total_marks: number | null; status: string; submitted_count: number }
interface Preview { exam: { id: number; title: string }; component: ScoreComponent; rows: CbtPreviewRow[] }
interface Props {
  classLevelId: number
  subjectId: number
  components: ScoreComponent[]
  onClose: () => void
  onApply: (rows: CbtPreviewRow[], componentId: number, onlyEmpty: boolean, label: string) => void
}

const STATUS_LABEL: Record<CbtPreviewRow["status"], string> = {
  ok: "Ready",
  not_taken: "Did not take it",
  pending_marking: "Essay answers not marked yet",
  no_maximum: "Exam has no total marks",
}

export function CbtImportModal({ classLevelId, subjectId, components, onClose, onApply }: Props) {
  const [exams, setExams] = useState<CbtExam[] | null>(null)
  const [examsError, setExamsError] = useState<ErrorInfo | null>(null)
  const [componentId, setComponentId] = useState<number>(components.find((component) => !component.is_exam)?.id ?? components[0]?.id ?? 0)
  const [examId, setExamId] = useState<number | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState<ErrorInfo | null>(null)
  const [onlyEmpty, setOnlyEmpty] = useState(true)

  const loadExams = useCallback(async () => {
    setExams(null)
    setExamsError(null)
    try {
      const result = await bffClient.action<{ exams: CbtExam[] }>("scores-cbt-exams", { params: { class_level_id: classLevelId, subject_id: subjectId } })
      setExams(result.exams ?? [])
    } catch (reason) { setExamsError(errorInfo(reason, "The CBT exams could not be loaded.")) }
  }, [classLevelId, subjectId])
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadExams() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadExams])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !previewing) onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, previewing])

  const runPreview = async () => {
    if (!examId || !componentId) return
    setPreviewing(true)
    setPreviewError(null)
    setPreview(null)
    try {
      setPreview(await bffClient.action<Preview>("scores-cbt-preview", { payload: { class_level_id: classLevelId, subject_id: subjectId, component_id: componentId, exam_id: examId } }))
    } catch (reason) { setPreviewError(errorInfo(reason, "The CBT scores could not be read.")) }
    finally { setPreviewing(false) }
  }

  const counts = useMemo(() => {
    const result = { ok: 0, not_taken: 0, pending_marking: 0, no_maximum: 0 }
    for (const row of preview?.rows ?? []) result[row.status] += 1
    return result
  }, [preview])
  const component = components.find((item) => item.id === componentId)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="cbt-import-title">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-7 py-5">
          <div>
            <h2 id="cbt-import-title" className="font-heading text-xl font-bold text-gray-900">Import scores from a CBT exam</h2>
            <p className="mt-1 text-sm text-gray-500">Each student&apos;s latest CBT score is scaled to the column maximum. Nothing is saved until you press Save on the sheet.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-7 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">Put the scores in</span>
              <select value={componentId} onChange={(event) => { setComponentId(Number(event.target.value)); setPreview(null) }} className="w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30">
                {components.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code}, out of {item.max_score})</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">CBT exam</span>
              <select value={examId ?? ""} disabled={!exams || exams.length === 0} onChange={(event) => { setExamId(event.target.value ? Number(event.target.value) : null); setPreview(null) }} className="w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:bg-gray-50">
                <option value="">{exams === null && !examsError ? "Loading exams…" : "Choose an exam"}</option>
                {(exams ?? []).map((exam) => <option key={exam.id} value={exam.id}>{exam.title} · {exam.submitted_count} submitted</option>)}
              </select>
            </label>
          </div>

          {examsError ? <Notice tone="error">{examsError.message} <button type="button" onClick={() => void loadExams()} className="ml-1 font-semibold underline">Try again</button></Notice> : null}
          {exams && exams.length === 0 ? (
            <div className="rounded-2xl bg-[#F9F5F1] px-5 py-6 text-center text-sm text-gray-600"><FileQuestion className="mx-auto mb-2 h-6 w-6 text-gray-400" /> There are no CBT exams for this subject yet.</div>
          ) : null}
          {previewError ? <Notice tone="error">{previewError.message}</Notice> : null}

          {previewing ? <div className="py-8 text-center text-sm text-gray-500"><LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin text-[#B22234]" /> Reading CBT scores…</div> : null}

          {preview ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-green-100 px-3 py-1 font-medium text-green-800">{counts.ok} ready</span>
                {counts.not_taken ? <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-600">{counts.not_taken} did not take it</span> : null}
                {counts.pending_marking ? <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">{counts.pending_marking} awaiting essay marking</span> : null}
                {counts.no_maximum ? <span className="rounded-full bg-red-100 px-3 py-1 font-medium text-red-700">{counts.no_maximum} without exam total</span> : null}
              </div>
              {preview.rows.length === 0 ? <p className="text-sm text-gray-500">There are no active students in this class.</p> : (
                <div className="max-h-72 overflow-y-auto rounded-2xl border border-gray-100">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-[#F9F5F1] text-left text-xs uppercase tracking-wide text-gray-500">
                      <tr><th className="px-4 py-2">Student</th><th className="px-4 py-2 text-center">CBT score</th><th className="px-4 py-2 text-center">{component?.code ?? "Score"} /{component?.max_score}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {preview.rows.map((row) => (
                        <tr key={row.student_id}>
                          <td className="px-4 py-2"><div className="font-medium text-gray-900">{row.full_name}</div><div className="text-xs text-gray-400">{row.student_code || ""}</div></td>
                          <td className="px-4 py-2 text-center tabular-nums text-gray-600">{row.raw_score === null ? "—" : `${row.raw_score} / ${row.raw_max ?? "?"}`}</td>
                          <td className="px-4 py-2 text-center">{row.status === "ok" ? <span className="font-semibold tabular-nums text-gray-900">{row.scaled}</span> : <span className="text-xs text-gray-500">{STATUS_LABEL[row.status]}</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={onlyEmpty} onChange={(event) => setOnlyEmpty(event.target.checked)} className="h-4 w-4 accent-[#B22234]" />
                Keep scores already entered in this column (only fill empty cells)
              </label>
            </div>
          ) : null}
        </div>

        <div className="flex gap-3 border-t border-gray-100 px-7 py-5">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border-2 border-[#D9C6B2] py-3 text-sm font-medium text-gray-700 hover:border-gray-400">Cancel</button>
          {preview ? (
            <button type="button" disabled={counts.ok === 0} onClick={() => onApply(preview.rows, preview.component.id, onlyEmpty, preview.component.name)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#B22234] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              <Download className="h-4 w-4" /> Place {counts.ok} score{counts.ok === 1 ? "" : "s"} in the sheet
            </button>
          ) : (
            <button type="button" disabled={!examId || previewing} onClick={() => void runPreview()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#B22234] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {previewing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} Preview scores
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
