"use client"

/**
 * Arrange a class's subjects (migration 020). Saved per class and used on the broadsheet,
 * printed report sheets and students' reports for every term. Class teacher or administrator.
 */

import { useCallback, useEffect, useState } from "react"
import { ArrowDownAZ, ChevronDown, ChevronUp, LoaderCircle, Save, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo } from "@/features/scores/ui"
import { alphabetical, moveItem, orderToSave, sameOrder } from "./subjectOrder"
import type { Broadsheet, SubjectStat } from "./types"

const NOT_READY = "Arranging subjects is not switched on yet: the database update (migration 020) has not been applied."

export function SubjectOrderDialog({ sheet, termId, classLevelId, onCancel, onSaved }: {
  sheet: Broadsheet
  termId: number
  classLevelId: number
  onCancel: () => void
  onSaved: (subjects: SubjectStat[]) => void
}) {
  const [subjects, setSubjects] = useState<SubjectStat[]>(sheet.subjects)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const changed = !sameOrder(subjects, sheet.subjects)

  const close = useCallback(() => {
    if (saving) return
    if (changed && !window.confirm("Discard the new subject order?")) return
    onCancel()
  }, [saving, changed, onCancel])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [close])

  const move = (index: number, delta: number) => { setError(null); setSubjects((current) => moveItem(current, index, delta)) }

  const save = async () => {
    setSaving(true); setError(null)
    try {
      const result = await bffClient.action<{ saved: number; broadsheet?: Broadsheet }>("results-subject-order-save", {
        payload: { class_level_id: classLevelId, term_id: termId, subject_ids: orderToSave(subjects) },
      })
      onSaved(result.broadsheet?.subjects ?? subjects)
    } catch (reason) {
      setError(errorInfo(reason, "The subject order could not be saved.", NOT_READY).message)
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="subject-order-title">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-2 flex items-start justify-between gap-4">
          <h2 id="subject-order-title" className="font-heading text-lg font-bold text-gray-900">Arrange subjects · {sheet.class_level.name}</h2>
          <button type="button" onClick={close} disabled={saving} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </div>
        <p className="text-sm leading-6 text-gray-600">
          This order is used on the broadsheet, the printed report sheets and students&apos; reports, for every term. Subjects added later go after these, in A–Z order.
        </p>

        <ol className="mt-4 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {subjects.map((subject, index) => (
            <li key={subject.id} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-[#F9F5F1] px-3 py-2">
              <span className="w-6 text-right text-sm font-semibold tabular-nums text-gray-400">{index + 1}</span>
              <span className="flex-1 text-sm font-medium text-gray-900">{subject.name}</span>
              <button type="button" onClick={() => move(index, -1)} disabled={saving || index === 0} aria-label={`Move ${subject.name} up`} title="Move up" className="rounded-lg p-1.5 text-gray-600 hover:bg-white disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(index, 1)} disabled={saving || index === subjects.length - 1} aria-label={`Move ${subject.name} down`} title="Move down" className="rounded-lg p-1.5 text-gray-600 hover:bg-white disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
            </li>
          ))}
        </ol>

        {error ? <div className="mt-3"><Notice tone="error" onDismiss={() => setError(null)}>{error}</Notice></div> : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => { setError(null); setSubjects(alphabetical(subjects)) }} disabled={saving} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50">
            <ArrowDownAZ className="h-4 w-4" /> Sort A–Z
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={close} disabled={saving} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">Cancel</button>
            <button type="button" onClick={() => void save()} disabled={saving || !changed} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save order
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
