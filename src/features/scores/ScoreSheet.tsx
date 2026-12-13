"use client"

/**
 * One term score sheet: a class, a subject and a term (teacher score entry, API migration
 * 016). Used by the teacher portal and by the admin "Score Entry" page.
 *
 * Data safety: only changed cells are sent; every cell is checked before saving and the
 * server saves all or nothing; unsaved changes are also kept on this device (local draft)
 * so a lost connection or an ended sign-in does not lose typing.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { CheckCircle2, Download, Lock, Save, Search, Undo2, Users } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { CbtImportModal } from "./CbtImportModal"
import {
  applyCbtScores, buildEntries, cellKey, changedKeys, detailsToCells, initialValues, invalidCells, rowTotal, sanitizeInput,
  type CbtPreviewRow, type CellValues, type SaveEntry, type Sheet,
} from "./sheetModel"
import { EmptyPanel, ErrorPanel, Notice, SheetSkeleton, errorInfo, useUnsavedChangesGuard, type ErrorInfo } from "./ui"

interface Props {
  termId: number | null
  classLevelId: number
  subjectId: number
  onDirtyChange?: (dirty: boolean) => void
}
type LoadState = { status: "loading" } | { status: "error"; error: ErrorInfo } | { status: "ready" }
interface Draft { savedAt: number; values: CellValues }

const DRAFT_DAYS = 7
const draftKey = (termId: number, classLevelId: number, subjectId: number) => `gfms-score-draft:${termId}:${classLevelId}:${subjectId}`
const readDraft = (key: string): Draft | null => {
  try {
    const draft = JSON.parse(window.localStorage.getItem(key) || "null") as Draft | null
    if (!draft || typeof draft.savedAt !== "number" || !draft.values || Date.now() - draft.savedAt > DRAFT_DAYS * 86_400_000) return null
    return draft
  } catch { return null }
}
const writeDraft = (key: string, draft: Draft | null) => {
  try {
    if (draft) window.localStorage.setItem(key, JSON.stringify(draft))
    else window.localStorage.removeItem(key)
  } catch { /* storage full or blocked: the on-screen values are still there */ }
}
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null)

export function ScoreSheet({ termId, classLevelId, subjectId, onDirtyChange }: Props) {
  const [state, setState] = useState<LoadState>({ status: "loading" })
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [original, setOriginal] = useState<CellValues>({})
  const [values, setValues] = useState<CellValues>({})
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info" | "warning"; text: string } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [filter, setFilter] = useState("")
  const tableRef = useRef<HTMLTableElement>(null)

  const load = useCallback(async () => {
    setState({ status: "loading" })
    setNotice(null)
    setServerErrors({})
    try {
      const result = await bffClient.action<{ sheet: Sheet }>("scores-sheet", { params: { term_id: termId ?? undefined, class_level_id: classLevelId, subject_id: subjectId } })
      const loaded = result.sheet
      const base = initialValues(loaded)
      setSheet(loaded)
      setOriginal(base)
      setValues(base)
      const saved = readDraft(draftKey(loaded.term.id, classLevelId, subjectId))
      // Offer the draft only when it still differs from what the server holds.
      const usable = saved ? Object.fromEntries(Object.entries(saved.values).filter(([key, text]) => key in base && base[key] !== text)) : {}
      setDraft(saved && Object.keys(usable).length ? { savedAt: saved.savedAt, values: usable } : null)
      setState({ status: "ready" })
    } catch (reason) {
      setState({ status: "error", error: errorInfo(reason, "The score sheet could not be loaded.") })
    }
  }, [termId, classLevelId, subjectId])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const components = useMemo(() => sheet?.components ?? [], [sheet])
  const changed = useMemo(() => changedKeys(values, original), [values, original])
  const changedSet = useMemo(() => new Set(changed), [changed])
  const invalid = useMemo(() => invalidCells(values, components), [values, components])
  const dirty = changed.length > 0
  const invalidCount = Object.keys(invalid).length

  useUnsavedChangesGuard(dirty)
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  // Keep unsaved typing on this device until it is saved.
  useEffect(() => {
    if (!sheet) return
    const key = draftKey(sheet.term.id, classLevelId, subjectId)
    if (!dirty) { if (!draft) writeDraft(key, null); return }
    const timer = window.setTimeout(() => writeDraft(key, { savedAt: Date.now(), values: Object.fromEntries(changed.map((cell) => [cell, values[cell] ?? ""])) }), 400)
    return () => window.clearTimeout(timer)
  }, [changed, values, dirty, sheet, classLevelId, subjectId, draft])

  const setCell = (key: string, text: string) => {
    setValues((current) => ({ ...current, [key]: sanitizeInput(text) }))
    if (serverErrors[key]) setServerErrors((current) => { const next = { ...current }; delete next[key]; return next })
  }

  const moveFocus = (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
    const offsets: Record<string, [number, number]> = { Enter: [1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0] }
    const offset = offsets[event.key]
    if (!offset) return
    const target = tableRef.current?.querySelector<HTMLInputElement>(`input[data-cell="${row + offset[0]}-${column + offset[1]}"]`)
    if (target) { event.preventDefault(); target.focus(); target.select() }
  }

  const save = async () => {
    if (!sheet || !dirty || saving) return
    if (invalidCount) { setNotice({ tone: "error", text: `${invalidCount} score${invalidCount === 1 ? " needs" : "s need"} correcting (marked in red). Nothing was saved.` }); return }
    const entries: SaveEntry[] = buildEntries(values, original)
    setSaving(true)
    setNotice(null)
    try {
      const result = await bffClient.action<{ saved: number; cleared: number; sheet: Sheet }>("scores-sheet-save", {
        payload: { term_id: sheet.term.id, class_level_id: classLevelId, subject_id: subjectId, entries },
      })
      const base = initialValues(result.sheet)
      setSheet(result.sheet)
      setOriginal(base)
      setValues(base)
      setServerErrors({})
      setDraft(null)
      writeDraft(draftKey(result.sheet.term.id, classLevelId, subjectId), null)
      const parts = [`${result.saved} score${result.saved === 1 ? "" : "s"} saved`]
      if (result.cleared) parts.push(`${result.cleared} cleared`)
      setNotice({ tone: "success", text: `${parts.join(", ")}.` })
    } catch (reason) {
      const info = errorInfo(reason, "The scores could not be saved. Your changes are still on this page; try again.")
      setServerErrors(detailsToCells(info.details, entries))
      setNotice({ tone: "error", text: info.status === 401 ? "Your sign-in has ended. Your changes are kept on this device: sign in again, open this sheet and restore them." : info.message })
    } finally { setSaving(false) }
  }

  const undo = () => {
    if (!window.confirm(`Undo ${changed.length} unsaved change${changed.length === 1 ? "" : "s"}?`)) return
    setValues(original)
    setServerErrors({})
    setNotice(null)
  }

  const restoreDraft = () => {
    if (!draft) return
    setValues((current) => ({ ...current, ...draft.values }))
    setDraft(null)
    setNotice({ tone: "info", text: "Unsaved scores restored. Check them, then press Save." })
  }
  const discardDraft = () => {
    if (sheet) writeDraft(draftKey(sheet.term.id, classLevelId, subjectId), null)
    setDraft(null)
  }

  const applyImport = (rows: CbtPreviewRow[], componentId: number, onlyEmpty: boolean, label: string) => {
    const result = applyCbtScores(values, rows, componentId, onlyEmpty)
    setValues(result.values)
    setImportOpen(false)
    const skipped = result.skipped ? ` ${result.skipped} existing score${result.skipped === 1 ? " was" : "s were"} kept.` : ""
    setNotice({ tone: "info", text: `${result.applied} score${result.applied === 1 ? "" : "s"} placed in ${label} from the CBT.${skipped} Review them, then press Save.` })
  }

  if (state.status === "loading") return <SheetSkeleton />
  if (state.status === "error") return <ErrorPanel error={state.error} onRetry={() => void load()} />
  if (!sheet) return null

  const editable = sheet.can_edit
  const query = filter.trim().toLowerCase()
  const rows = sheet.students.map((student, index) => ({ student, index })).filter(({ student }) => !query || student.full_name.toLowerCase().includes(query) || String(student.student_id ?? "").toLowerCase().includes(query))
  const completeCount = sheet.students.filter((student) => rowTotal(values, student.id, components).filled === components.length).length
  const saveLabel = saving ? "Saving…" : dirty ? `Save ${changed.length} change${changed.length === 1 ? "" : "s"}` : "Saved"

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-gray-900">{sheet.subject.name} · {sheet.class_level.name}</h2>
            <p className="text-sm text-gray-500">{sheet.term.name}{sheet.term.session_name ? `, ${sheet.term.session_name}` : ""}{sheet.term.is_current ? " (current term)" : ""}</p>
            <p className="mt-1 text-xs text-gray-400">
              {components.map((component) => `${component.code} /${component.max_score}`).join(" · ")} = {sheet.max_total}
              {sheet.last_updated ? ` · last saved ${when(sheet.last_updated)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setImportOpen(true)} disabled={!editable || sheet.students.length === 0} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2.5 text-sm font-medium text-gray-700 hover:border-[#B22234] hover:text-[#B22234] disabled:opacity-50">
              <Download className="h-4 w-4" /> Import from CBT
            </button>
            <button type="button" onClick={undo} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2.5 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">
              <Undo2 className="h-4 w-4" /> Undo
            </button>
            <button type="button" onClick={() => void save()} disabled={!editable || !dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : dirty ? <Save className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {saveLabel}
            </button>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <div className="h-2 w-40 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${sheet.students.length ? (completeCount / sheet.students.length) * 100 : 0}%` }} /></div>
            {completeCount} of {sheet.students.length} students complete
          </div>
          {sheet.students.length > 12 ? (
            <label className="relative block sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find a student" className="w-full rounded-xl border border-[#D9C6B2] py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
            </label>
          ) : null}
        </div>
      </section>

      {!editable ? <Notice tone="warning"><span className="inline-flex items-center gap-1 font-semibold"><Lock className="h-4 w-4" /> Read only.</span> {sheet.locked_reason || "These scores can no longer be changed."}</Notice> : null}
      {draft ? (
        <Notice tone="warning">
          This device has {Object.keys(draft.values).length} unsaved score{Object.keys(draft.values).length === 1 ? "" : "s"} for this sheet from {new Date(draft.savedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
          <span className="ml-2 inline-flex gap-2">
            <button type="button" onClick={restoreDraft} className="font-semibold underline">Restore them</button>
            <button type="button" onClick={discardDraft} className="font-semibold underline">Discard</button>
          </span>
        </Notice>
      ) : null}
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
      {invalidCount && !notice ? <Notice tone="error">{invalidCount} score{invalidCount === 1 ? " needs" : "s need"} correcting (marked in red) before you can save.</Notice> : null}

      {sheet.students.length === 0 ? (
        <EmptyPanel icon={<Users className="h-6 w-6" />} title="No students in this class" message="There are no active students in this class yet. Students appear here once the administrator adds them to the class." />
      ) : rows.length === 0 ? (
        <EmptyPanel icon={<Search className="h-6 w-6" />} title="No matching students" message={`No student name or ID matches "${filter}".`} />
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-white shadow-sm">
          <table ref={tableRef} className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 z-10 bg-[#F9F5F1] text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="w-10 px-4 py-3">#</th>
                <th className="px-4 py-3">Student</th>
                {components.map((component) => (
                  <th key={component.id} className="px-2 py-3 text-center" title={component.name}>{component.code}<span className="block text-[10px] font-normal normal-case text-gray-400">/ {component.max_score}</span></th>
                ))}
                <th className="px-4 py-3 text-center">Total<span className="block text-[10px] font-normal normal-case text-gray-400">/ {sheet.max_total}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map(({ student, index }, rowPosition) => {
                const totals = rowTotal(values, student.id, components)
                const complete = totals.filled === components.length
                return (
                  <tr key={student.id} className={student.in_class ? "hover:bg-[#FDFBF9]" : "bg-gray-50/60"}>
                    <td className="px-4 py-2 text-xs text-gray-400">{index + 1}</td>
                    <td className="px-4 py-2">
                      <div className="font-medium text-gray-900">{student.full_name}</div>
                      <div className="text-xs text-gray-400">{student.student_id || "No ID"}{student.in_class ? "" : " · no longer in this class"}</div>
                    </td>
                    {components.map((component, column) => {
                      const key = cellKey(student.id, component.id)
                      const problem = invalid[key] || serverErrors[key]
                      const isChanged = changedSet.has(key)
                      return (
                        <td key={component.id} className="px-2 py-2 text-center">
                          <input
                            data-cell={`${rowPosition}-${column}`}
                            value={values[key] ?? ""}
                            onChange={(event) => setCell(key, event.target.value)}
                            onKeyDown={(event) => moveFocus(event, rowPosition, column)}
                            onFocus={(event) => event.target.select()}
                            disabled={!editable || saving}
                            inputMode="decimal"
                            autoComplete="off"
                            aria-label={`${component.name} for ${student.full_name}, out of ${component.max_score}`}
                            aria-invalid={Boolean(problem)}
                            title={problem || undefined}
                            className={`w-16 rounded-lg border px-2 py-1.5 text-center text-sm tabular-nums focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-500 ${problem ? "border-red-400 bg-red-50 text-red-800 focus:ring-red-300" : isChanged ? "border-amber-300 bg-amber-50 focus:ring-[#B22234]/30" : "border-[#E8D9CB] focus:ring-[#B22234]/30"}`}
                          />
                          {problem ? <span className="mt-0.5 block text-[10px] leading-tight text-red-700">{problem}</span> : null}
                        </td>
                      )
                    })}
                    <td className="px-4 py-2 text-center">
                      <span className={`inline-flex min-w-12 items-center justify-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${complete ? "bg-green-100 text-green-800" : totals.total === null ? "text-gray-300" : "bg-gray-100 text-gray-700"}`}>
                        {totals.total === null ? "—" : totals.total}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {dirty ? (
        <div className="sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-2xl bg-gray-900 px-5 py-3 text-sm text-white shadow-xl">
          <span>{changed.length} unsaved change{changed.length === 1 ? "" : "s"}{invalidCount ? ` · ${invalidCount} to correct` : ""}</span>
          <button type="button" onClick={() => void save()} disabled={saving || !editable} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 font-semibold text-gray-900 hover:bg-gray-100 disabled:opacity-60">
            {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-900" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save now"}
          </button>
        </div>
      ) : null}

      {importOpen ? (
        <CbtImportModal classLevelId={classLevelId} subjectId={subjectId} components={components} onClose={() => setImportOpen(false)} onApply={applyImport} />
      ) : null}
    </div>
  )
}
