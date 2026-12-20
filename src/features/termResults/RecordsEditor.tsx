"use client"

/**
 * Attendance (days present) and 1–5 behaviour / practical skills ratings for one class and
 * term (API migration 018). Written by the class teacher or an administrator; locked once the
 * results are released. Unsaved entries are kept in this browser (localStorage) until saved or
 * discarded, like the comments.
 */

import { useEffect, useMemo, useState } from "react"
import { CalendarCheck, LoaderCircle, Save, Undo2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo, useUnsavedChangesGuard } from "@/features/scores/ui"
import { changedRecords, daysAbsent, initialRecords, invalidDays, studentsWithResults, type RecordDraft } from "./reportCard"
import { RESULTS_NOT_READY } from "./messages"
import type { Broadsheet } from "./types"

const MAX_PER_REQUEST = 300
const draftKey = (sheet: Broadsheet) => `gfms-records-draft:${sheet.term.id}:${sheet.class_level.id}`

function readStoredDraft(key: string): RecordDraft | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || "null") as { draft?: RecordDraft } | null
    return parsed && typeof parsed.draft === "object" && parsed.draft ? parsed.draft : null
  } catch { return null }
}
function storeDraft(key: string, draft: RecordDraft | null) {
  try {
    if (draft) window.localStorage.setItem(key, JSON.stringify({ draft, saved_at: new Date().toISOString() }))
    else window.localStorage.removeItem(key)
  } catch { /* storage full or blocked: the draft simply is not kept */ }
}

export function RecordsEditor({ portal, sheet, onSaved, onReleasedConflict, onDirtyChange }: {
  portal: "teacher" | "admin"
  sheet: Broadsheet
  onSaved: (next: Broadsheet) => void
  onReleasedConflict: () => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const traits = useMemo(() => sheet.rating_traits ?? [], [sheet.rating_traits])
  const scale = sheet.rating_scale ?? []
  const groups = useMemo(() => ([["behaviour", "Behaviour & Attitude"], ["skills", "Practical Skills"]] as const)
    .map(([group, label]) => ({ group, label, traits: traits.filter((trait) => trait.group === group) }))
    .filter((entry) => entry.traits.length > 0), [traits])
  const ordered = useMemo(() => groups.flatMap((entry) => entry.traits), [groups])
  const students = useMemo(() => [...studentsWithResults(sheet)].sort((a, b) => a.full_name.localeCompare(b.full_name)), [sheet])
  const schoolDays = sheet.settings?.school_days ?? null
  const key = draftKey(sheet)
  const ready = sheet.extras_ready === true
  const editable = ready && !sheet.release.released

  const [start] = useState(() => {
    const base = initialRecords(sheet.students, traits)
    const stored = editable ? readStoredDraft(key) : null
    if (!stored) return { draft: base, restored: false }
    const merged: RecordDraft = { ...base }
    for (const [id, value] of Object.entries(stored)) {
      if (!merged[id] || !value || typeof value !== "object") continue
      merged[id] = { days: typeof value.days === "string" ? value.days : merged[id].days, ratings: { ...merged[id].ratings, ...(value.ratings ?? {}) } }
    }
    return changedRecords(students, merged, traits).length ? { draft: merged, restored: true } : { draft: base, restored: false }
  })
  const [draft, setDraft] = useState<RecordDraft>(start.draft)
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info" | "warning"; text: string } | null>(start.restored ? { tone: "info", text: "Unsaved attendance and ratings from your last visit were restored. Save them, or press Undo changes to discard them." } : null)
  const [invalid, setInvalid] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const changes = useMemo(() => changedRecords(students, draft, traits), [students, draft, traits])
  const dirty = editable && changes.length > 0
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  useUnsavedChangesGuard(dirty, "You have unsaved attendance or ratings. Leave without saving?")

  const write = (change: (current: RecordDraft) => RecordDraft, touched: string[]) => {
    setDraft((current) => { const next = change(current); storeDraft(key, next); return next })
    if (touched.some((id) => invalid.has(id))) setInvalid((current) => { const next = new Set(current); touched.forEach((id) => next.delete(id)); return next })
  }
  const setDays = (studentId: string, value: string) => write((current) => ({ ...current, [studentId]: { ...current[studentId]!, days: value.replace(/[^\d]/g, "").slice(0, 3) } }), [studentId])
  const setRating = (studentId: string, trait: string, value: string) => write((current) => ({ ...current, [studentId]: { ...current[studentId]!, ratings: { ...current[studentId]!.ratings, [trait]: value } } }), [studentId])
  const fillFullAttendance = () => {
    if (schoolDays === null) return
    const empty = students.filter((student) => !(draft[student.id]?.days ?? "").trim()).map((student) => student.id)
    if (!empty.length) { setNotice({ tone: "info", text: "Every student already has days present." }); return }
    write((current) => Object.fromEntries(Object.entries(current).map(([id, value]) => [id, empty.includes(id) ? { ...value, days: String(schoolDays) } : value])), empty)
    setNotice({ tone: "info", text: `Filled ${empty.length} empty entr${empty.length === 1 ? "y" : "ies"} with ${schoolDays} days. Correct anyone who was absent, then save.` })
  }

  const undo = () => {
    if (!window.confirm(`Discard unsaved attendance and ratings for ${changes.length} student${changes.length === 1 ? "" : "s"}?`)) return
    setDraft(initialRecords(sheet.students, traits)); storeDraft(key, null); setInvalid(new Set()); setNotice(null)
  }

  const save = async () => {
    const bad = invalidDays(Object.fromEntries(students.map((student) => [student.id, draft[student.id] ?? { days: "", ratings: {} }])), schoolDays)
    if (bad.length) {
      setInvalid(new Set(bad))
      setNotice({ tone: "error", text: `${bad.length} student${bad.length === 1 ? " has" : "s have"} days present that ${schoolDays === null ? "is not a whole number" : `is not a whole number from 0 to ${schoolDays} (the school days opened)`}. Correct the highlighted rows.` })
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
          const result = await bffClient.action<{ saved: number; broadsheet: Broadsheet }>("results-records-save", { payload: { term_id: sheet.term.id, class_level_id: sheet.class_level.id, records: batch } })
          latest = result.broadsheet; saved += result.saved
        } catch (reason) {
          const info = errorInfo(reason, "The attendance and ratings could not be saved.", RESULTS_NOT_READY)
          if (info.code === "RESULTS_RELEASED") { onReleasedConflict(); setNotice({ tone: "warning", text: `${info.message} Your unsaved entries are kept in this browser.` }); return }
          const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
          const flagged = new Set<string>()
          const lines = details.map((item) => {
            const match = /^records\[(\d+)\]/.exec(item.field ?? "")
            const entry = match ? batch[Number(match[1])] : undefined
            if (entry) flagged.add(entry.student_id)
            const name = entry ? students.find((student) => student.id === entry.student_id)?.full_name : undefined
            return `${name ?? "An entry"}: ${item.issue ?? "invalid"}.`
          })
          setInvalid(flagged)
          setNotice({ tone: "error", text: [info.message, ...lines].join(" ") })
          return
        }
      }
      if (latest) {
        completed = true
        onSaved(latest)
        setDraft(initialRecords(latest.students, latest.rating_traits ?? traits))
        storeDraft(key, null)
        setNotice({ tone: "success", text: `Saved attendance and ratings for ${saved} student${saved === 1 ? "" : "s"}.` })
      }
    } finally {
      setSaving(false)
      if (!completed && latest) onSaved(latest)
    }
  }

  if (!ready) {
    return (
      <Notice tone="info">
        Attendance and behaviour / practical skills ratings are not switched on yet: the database update (migration 018) has not been applied.
        {portal === "admin" ? " Apply it in Supabase, then reload this page." : " Ask the administrator to apply it."} Report cards still print, with these sections left blank.
      </Notice>
    )
  }

  const cell = "border-b border-[#F0E6DC] px-2 py-1.5"
  const select = "w-full min-w-[52px] rounded-lg border bg-white px-1.5 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:bg-gray-50 disabled:text-gray-600"

  return (
    <div className="space-y-3">
      <div className="sticky top-[72px] z-10 flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="text-sm text-gray-600">
          {!editable ? "Attendance and ratings are locked because the results are released."
            : "Enter days present and rate each trait from 5 (excellent) to 1 (no regard), as on the paper report sheet."}
          <span className="ml-2 text-gray-500">School days opened: <strong className="text-gray-800">{schoolDays ?? "not set"}</strong>{schoolDays === null ? (portal === "admin" ? " (set it under Term details)" : " (the administrator sets this)") : null}</span>
          {dirty ? <span className="ml-2 font-semibold text-amber-700">{changes.length} unsaved</span> : null}
        </div>
        {editable ? (
          <div className="flex flex-wrap gap-2">
            {schoolDays !== null ? (
              <button type="button" onClick={fillFullAttendance} disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><CalendarCheck className="h-4 w-4" /> Fill empty with {schoolDays}</button>
            ) : null}
            <button type="button" onClick={undo} disabled={!dirty || saving} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><Undo2 className="h-4 w-4" /> Undo changes</button>
            <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save"}
            </button>
          </div>
        ) : null}
      </div>
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}

      <div className="overflow-x-auto rounded-3xl bg-white shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-[#F9F5F1] text-xs text-gray-600">
              <th rowSpan={2} className="sticky left-0 z-[1] bg-[#F9F5F1] px-3 py-2 text-left font-semibold">Student</th>
              <th rowSpan={2} className="px-2 py-2 text-center font-semibold">Days present{schoolDays !== null ? <div className="font-normal text-gray-400">of {schoolDays}</div> : null}</th>
              {groups.map((entry) => <th key={entry.group} colSpan={entry.traits.length} className="border-l border-[#EADFD3] px-2 pt-2 text-center font-semibold text-[#8B0000]">{entry.label}</th>)}
            </tr>
            <tr className="bg-[#F9F5F1] text-xs text-gray-600">
              {groups.map((entry) => entry.traits.map((trait, index) => (
                <th key={trait.key} className={`px-2 pb-2 pt-1 text-center font-medium ${index === 0 ? "border-l border-[#EADFD3]" : ""}`}>{trait.label}</th>
              )))}
            </tr>
          </thead>
          <tbody>
            {students.map((student) => {
              const value = draft[student.id] ?? { days: "", ratings: {} }
              const bad = invalid.has(student.id)
              const present = value.days.trim() === "" ? null : Number(value.days)
              const absent = daysAbsent(schoolDays, Number.isFinite(present) ? present : null)
              return (
                <tr key={student.id} className={bad ? "bg-red-50" : "hover:bg-[#FDFAF7]"}>
                  <td className={`${cell} sticky left-0 z-[1] min-w-[180px] px-3 ${bad ? "bg-red-50" : "bg-white"}`}>
                    <div className="font-medium text-gray-900">{student.full_name}</div>
                    {student.student_id ? <div className="text-xs text-gray-400">{student.student_id}</div> : null}
                  </td>
                  <td className={`${cell} text-center`}>
                    <input
                      inputMode="numeric"
                      aria-label={`Days present for ${student.full_name}`}
                      value={value.days}
                      disabled={!editable || saving}
                      onChange={(event) => setDays(student.id, event.target.value)}
                      className={`w-16 rounded-lg border px-2 py-1 text-center text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:bg-gray-50 ${bad ? "border-red-400" : "border-[#D9C6B2]"}`}
                    />
                    {absent !== null && absent > 0 ? <div className="mt-0.5 text-[11px] text-gray-400">{absent} absent</div> : null}
                  </td>
                  {ordered.map((trait, index) => (
                    <td key={trait.key} className={`${cell} text-center ${groups.some((entry) => entry.traits[0]?.key === trait.key) && index > 0 ? "border-l border-[#F0E6DC]" : ""}`}>
                      <select
                        aria-label={`${trait.label} for ${student.full_name}`}
                        value={value.ratings[trait.key] ?? ""}
                        disabled={!editable || saving}
                        onChange={(event) => setRating(student.id, trait.key, event.target.value)}
                        className={`${select} ${value.ratings[trait.key] ? "border-[#D9C6B2]" : "border-dashed border-[#D9C6B2] text-gray-400"}`}
                      >
                        <option value="">—</option>
                        {scale.map((level) => <option key={level.value} value={String(level.value)} title={level.label}>{level.value}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="px-1 text-xs text-gray-500">Key to ratings: {scale.map((level) => `${level.value}. ${level.label}`).join(" • ")}</p>
    </div>
  )
}
