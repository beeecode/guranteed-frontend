"use client"

/**
 * Report card comments for one class and term. Class teachers write the class teacher's
 * comment; administrators can write both comments. Unsaved text is kept in this browser
 * (localStorage) until it is saved or discarded, so a closed tab does not lose it.
 */

import { useEffect, useMemo, useState } from "react"
import { LoaderCircle, Save, Undo2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo, useUnsavedChangesGuard } from "@/features/scores/ui"
import { MAX_COMMENT_LENGTH, changedComments, formatScore, initialComments, ordinal, studentsWithResults, tooLongComments, type CommentDraft, type CommentField } from "./reportCard"
import { RESULTS_NOT_READY } from "./messages"
import type { Broadsheet } from "./types"

const MAX_PER_REQUEST = 300
const draftKey = (sheet: Broadsheet) => `gfms-comments-draft:${sheet.term.id}:${sheet.class_level.id}`

function readStoredDraft(key: string): CommentDraft | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || "null") as { draft?: CommentDraft } | null
    return parsed && typeof parsed.draft === "object" && parsed.draft ? parsed.draft : null
  } catch { return null }
}
function storeDraft(key: string, draft: CommentDraft | null) {
  try {
    if (draft) window.localStorage.setItem(key, JSON.stringify({ draft, saved_at: new Date().toISOString() }))
    else window.localStorage.removeItem(key)
  } catch { /* storage full or blocked: the draft simply is not kept */ }
}

export function CommentsEditor({ portal, sheet, onSaved, onReleasedConflict, onDirtyChange }: {
  portal: "teacher" | "admin"
  sheet: Broadsheet
  onSaved: (next: Broadsheet) => void
  onReleasedConflict: () => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const fields: CommentField[] = useMemo(() => (portal === "admin" ? ["class_teacher_comment", "principal_comment"] : ["class_teacher_comment"]), [portal])
  const students = useMemo(() => [...studentsWithResults(sheet)].sort((a, b) => a.full_name.localeCompare(b.full_name)), [sheet])
  const key = draftKey(sheet)
  const editable = !sheet.release.released
  // Unsaved comments from a previous visit are restored on first render. This component only
  // renders in the browser, after the broadsheet has loaded, so localStorage is available.
  const [start] = useState(() => {
    const base = initialComments(sheet.students)
    const stored = editable ? readStoredDraft(key) : null
    if (!stored) return { draft: base, restored: false }
    const merged = { ...base }
    for (const [id, value] of Object.entries(stored)) if (merged[id]) merged[id] = { ...merged[id], ...value }
    return changedComments(students, merged, fields).length ? { draft: merged, restored: true } : { draft: base, restored: false }
  })
  const [draft, setDraft] = useState<CommentDraft>(start.draft)
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info" | "warning"; text: string } | null>(start.restored ? { tone: "info", text: "Unsaved comments from your last visit were restored. Save them, or press Undo changes to discard them." } : null)
  const [invalid, setInvalid] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const changes = useMemo(() => changedComments(students, draft, fields), [students, draft, fields])
  const dirty = editable && changes.length > 0
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useUnsavedChangesGuard(dirty, "You have unsaved report card comments. Leave without saving?")

  const update = (studentId: string, field: CommentField, value: string) => {
    setDraft((current) => {
      const next = { ...current, [studentId]: { ...current[studentId], [field]: value.slice(0, MAX_COMMENT_LENGTH + 50) } }
      storeDraft(key, next)
      return next
    })
    if (invalid.has(studentId)) setInvalid((current) => { const next = new Set(current); next.delete(studentId); return next })
  }

  const undo = () => {
    if (!window.confirm(`Discard ${changes.length} unsaved comment change${changes.length === 1 ? "" : "s"}?`)) return
    setDraft(initialComments(sheet.students)); storeDraft(key, null); setInvalid(new Set()); setNotice(null)
  }

  const save = async () => {
    const tooLong = tooLongComments(draft, fields)
    if (tooLong.length) {
      setInvalid(new Set(tooLong))
      setNotice({ tone: "error", text: `${tooLong.length} comment${tooLong.length === 1 ? " is" : "s are"} longer than ${MAX_COMMENT_LENGTH} characters. Shorten the highlighted comments.` })
      return
    }
    setSaving(true); setNotice(null); setInvalid(new Set())
    let latest: Broadsheet | null = null
    let saved = 0
    let completed = false
    try {
      for (let index = 0; index < changes.length; index += MAX_PER_REQUEST) {
        const batch = changes.slice(index, index + MAX_PER_REQUEST)
        try {
          const result = await bffClient.action<{ saved: number; broadsheet: Broadsheet }>("results-comments-save", { payload: { term_id: sheet.term.id, class_level_id: sheet.class_level.id, comments: batch } })
          latest = result.broadsheet; saved += result.saved
        } catch (reason) {
          const info = errorInfo(reason, "The comments could not be saved.", RESULTS_NOT_READY)
          if (info.code === "RESULTS_RELEASED") { onReleasedConflict(); setNotice({ tone: "warning", text: `${info.message} Your unsaved text is kept in this browser.` }); return }
          const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
          const bad = new Set<string>()
          const lines = details.map((item) => {
            const match = /^comments\[(\d+)\]/.exec(item.field ?? "")
            const entry = match ? batch[Number(match[1])] : undefined
            if (entry) bad.add(entry.student_id)
            const name = entry ? students.find((student) => student.id === entry.student_id)?.full_name : undefined
            return `${name ?? "A comment"}: ${item.issue ?? "invalid"}`
          })
          setInvalid(bad)
          setNotice({ tone: "error", text: [info.message, ...lines].join(" ") })
          return
        }
      }
      if (latest) {
        completed = true
        onSaved(latest)
        setDraft(initialComments(latest.students))
        storeDraft(key, null)
        setNotice({ tone: "success", text: `Saved ${saved} report card comment${saved === 1 ? "" : "s"}.` })
      }
    } finally {
      setSaving(false)
      // A later batch failed: show what the earlier batches saved; the rest stays unsaved.
      if (!completed && latest) onSaved(latest)
    }
  }

  const counter = (value: string) => {
    const length = value.trim().replace(/\s+/g, " ").length
    return <span className={`text-[11px] tabular-nums ${length > MAX_COMMENT_LENGTH ? "font-semibold text-red-600" : "text-gray-400"}`}>{length}/{MAX_COMMENT_LENGTH}</span>
  }
  const area = "w-full resize-y rounded-xl border px-3 py-2 text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:bg-gray-50 disabled:text-gray-600"

  return (
    <div className="space-y-3">
      <div className="sticky top-[72px] z-10 flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-600">
          {!editable ? "Comments are locked because the results are released."
            : portal === "admin" ? "Write the class teacher's and the head teacher's comment for each student."
              : "Write your comment for each student. The head teacher's comment is added by the administrator."}
          {dirty ? <span className="ml-2 font-semibold text-amber-700">{changes.length} unsaved</span> : null}
        </p>
        {editable ? (
          <div className="flex gap-2">
            <button type="button" onClick={undo} disabled={!dirty || saving} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><Undo2 className="h-4 w-4" /> Undo changes</button>
            <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save comments"}
            </button>
          </div>
        ) : null}
      </div>
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}

      <div className="space-y-3">
        {students.map((student) => {
          const value = draft[student.id] ?? {}
          const bad = invalid.has(student.id)
          return (
            <div key={student.id} className={`rounded-3xl bg-white p-4 shadow-sm ${bad ? "ring-2 ring-red-300" : ""}`}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-medium text-gray-900">{student.full_name}</span>
                  {student.student_id ? <span className="ml-2 text-xs text-gray-400">{student.student_id}</span> : null}
                </div>
                <div className="text-xs text-gray-500">Average <strong className="text-gray-800">{formatScore(student.average)}</strong> · Grade <strong className="text-[#8B0000]">{student.grade ?? "—"}</strong> · Position <strong className="text-gray-800">{ordinal(student.position)}</strong></div>
              </div>
              <div className={`grid gap-3 ${portal === "admin" || student.principal_comment ? "md:grid-cols-2" : ""}`}>
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-xs font-medium text-gray-700">Class teacher&apos;s comment {editable ? counter(value.class_teacher_comment ?? "") : null}</span>
                  <textarea rows={2} value={value.class_teacher_comment ?? ""} disabled={!editable || saving} onChange={(event) => update(student.id, "class_teacher_comment", event.target.value)} placeholder={editable ? "e.g. A focused and hardworking term." : "No comment."} className={`${area} ${bad ? "border-red-300" : "border-[#D9C6B2]"}`} />
                </label>
                {portal === "admin" ? (
                  <label className="block">
                    <span className="mb-1 flex items-center justify-between text-xs font-medium text-gray-700">Head teacher&apos;s comment {editable ? counter(value.principal_comment ?? "") : null}</span>
                    <textarea rows={2} value={value.principal_comment ?? ""} disabled={!editable || saving} onChange={(event) => update(student.id, "principal_comment", event.target.value)} placeholder={editable ? "e.g. Excellent result. Keep it up." : "No comment."} className={`${area} ${bad ? "border-red-300" : "border-[#D9C6B2]"}`} />
                  </label>
                ) : student.principal_comment ? (
                  <div>
                    <span className="mb-1 block text-xs font-medium text-gray-700">Head teacher&apos;s comment</span>
                    <p className="rounded-xl bg-[#F9F5F1] px-3 py-2 text-sm leading-6 text-gray-700">{student.principal_comment}</p>
                  </div>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
