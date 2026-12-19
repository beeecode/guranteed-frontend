"use client"

/**
 * Academic settings (API migration 016): academic sessions with their three terms, the
 * current term teachers enter scores into, and the score columns (CA1 20 + CA2 20 +
 * Exam 60 by default) whose maximums must add up to 100. Migration 017 adds the grade scale
 * and class teachers (term report cards).
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { CalendarDays, CheckCircle2, LoaderCircle, Plus, Save, Trash2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import type { ContextSession, ContextTerm } from "@/features/scores/ScoreEntryWorkspace"
import type { ScoreComponent } from "@/features/scores/sheetModel"
import { EmptyPanel, ErrorPanel, LoadingPanel, Notice, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { ClassTeachersPanel, GradeScalePanel } from "@/features/termResults/ResultSettingsPanels"
import { ReportSignaturesPanel } from "@/features/termResults/Signatures"

interface TermsPayload { sessions: ContextSession[]; current_term: (ContextTerm & { session_name: string | null }) | null }
interface DraftColumn { key: string; id?: number; code: string; name: string; max: string; is_exam: boolean }

const suggestedSession = () => {
  const now = new Date()
  const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1 // sessions start in September
  return `${start}/${start + 1}`
}
const toDraft = (components: ScoreComponent[]): DraftColumn[] => components.map((component) => ({ key: `id-${component.id}`, id: component.id, code: component.code, name: component.name, max: String(component.max_score), is_exam: component.is_exam }))
const detailsText = (info: ErrorInfo) => {
  const details = Array.isArray(info.details) ? (info.details as Array<{ issue?: string }>) : []
  return details.length ? `${info.message} ${details.map((item) => item.issue).filter(Boolean).join("; ")}.` : info.message
}

export function AcademicSettings() {
  return (
    <div className="space-y-8">
      <SessionsPanel />
      <ColumnsPanel />
      <GradeScalePanel />
      <ClassTeachersPanel />
      <ReportSignaturesPanel />
    </div>
  )
}

function SessionsPanel() {
  const [data, setData] = useState<TermsPayload | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const [name, setName] = useState(suggestedSession())
  const [creating, setCreating] = useState(false)
  const [switching, setSwitching] = useState<number | null>(null)

  const load = useCallback(async () => {
    try { setData(await bffClient.action<TermsPayload>("admin-academic-terms")); setError(null) }
    catch (reason) { setError(errorInfo(reason, "Sessions could not be loaded.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = name.replace(/\s+/g, "")
    const match = /^(\d{4})\/(\d{4})$/.exec(value)
    if (!match || Number(match[2]) !== Number(match[1]) + 1) { setNotice({ tone: "error", text: "Enter the session as two consecutive years, for example 2026/2027." }); return }
    setCreating(true); setNotice(null)
    try {
      setData(await bffClient.action<TermsPayload>("admin-academic-session-create", { payload: { name: value } }))
      setNotice({ tone: "success", text: `Session ${value} created with First, Second and Third Term.` })
    } catch (reason) { setNotice({ tone: "error", text: errorInfo(reason, "The session could not be created.").message }) }
    finally { setCreating(false) }
  }

  const makeCurrent = async (term: ContextTerm, sessionName: string) => {
    if (!window.confirm(`Make ${term.name}, ${sessionName} the current term? Teachers will enter scores into this term from now on.`)) return
    setSwitching(term.id); setNotice(null)
    try {
      setData(await bffClient.action<TermsPayload>("admin-academic-term-current", { params: { termId: term.id } }))
      setNotice({ tone: "success", text: `${term.name}, ${sessionName} is now the current term.` })
    } catch (reason) { setNotice({ tone: "error", text: errorInfo(reason, "The current term could not be changed.").message }) }
    finally { setSwitching(null) }
  }

  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold text-gray-900">Sessions and terms</h2>
      <p className="mb-4 text-sm text-gray-500">Teachers enter scores into the current term. Change it when a new term begins.</p>
      {error && !data ? <ErrorPanel error={error} onRetry={() => void load()} /> : !data ? <LoadingPanel label="Loading sessions…" /> : (
        <div className="space-y-4">
          <form onSubmit={create} className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-sm sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">New academic session</span>
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={9} placeholder="2026/2027" className="w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
            </label>
            <button type="submit" disabled={creating} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {creating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create session
            </button>
          </form>
          {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
          {data.sessions.length === 0 ? (
            <EmptyPanel icon={<CalendarDays className="h-6 w-6" />} title="No sessions yet" message="Create the current academic session. Its First Term becomes the current term." />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.sessions.map((session) => (
                <div key={session.id} className="rounded-3xl bg-white p-5 shadow-sm">
                  <div className="mb-3 font-heading text-base font-bold text-gray-900">{session.name}</div>
                  <div className="space-y-2">
                    {session.terms.map((term) => (
                      <div key={term.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${term.is_current ? "bg-green-50" : "bg-[#F9F5F1]"}`}>
                        <span className="text-sm text-gray-800">{term.name}</span>
                        {term.is_current ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700"><CheckCircle2 className="h-4 w-4" /> Current term</span>
                        ) : (
                          <button type="button" onClick={() => void makeCurrent(term, session.name)} disabled={switching !== null} className="inline-flex items-center gap-1 text-xs font-medium text-[#B22234] hover:underline disabled:opacity-50">
                            {switching === term.id ? <LoaderCircle className="h-3 w-3 animate-spin" /> : null} Make current
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function ColumnsPanel() {
  const [saved, setSaved] = useState<ScoreComponent[] | null>(null)
  const [columns, setColumns] = useState<DraftColumn[]>([])
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const result = await bffClient.action<{ components: ScoreComponent[] }>("admin-assessment-components")
      setSaved(result.components ?? [])
      setColumns(toDraft(result.components ?? []))
      setError(null)
    } catch (reason) { setError(errorInfo(reason, "Score columns could not be loaded.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const total = useMemo(() => columns.reduce((sum, column) => sum + (Number.isInteger(Number(column.max)) ? Number(column.max) : 0), 0), [columns])
  const dirty = useMemo(() => JSON.stringify(columns.map(({ key: _key, ...rest }) => rest)) !== JSON.stringify(toDraft(saved ?? []).map(({ key: _key, ...rest }) => rest)), [columns, saved])
  const problems = useMemo(() => {
    const list: string[] = []
    columns.forEach((column, index) => {
      if (!/^[A-Z0-9]{1,12}$/.test(column.code)) list.push(`Column ${index + 1}: the short code must be 1–12 letters or digits`)
      if (column.name.trim().length < 2 || column.name.trim().length > 40) list.push(`Column ${index + 1}: the name must be 2–40 characters`)
      const max = Number(column.max)
      if (!Number.isInteger(max) || max < 1 || max > 100) list.push(`Column ${index + 1}: the maximum must be a whole number from 1 to 100`)
    })
    const codes = columns.map((column) => column.code)
    if (new Set(codes).size !== codes.length) list.push("Each column needs a different short code")
    if (columns.length === 0) list.push("Keep at least one column")
    if (total !== 100) list.push(`The maximums must add up to 100 (now ${total})`)
    return list
  }, [columns, total])

  const update = (key: string, patch: Partial<DraftColumn>) => setColumns((current) => current.map((column) => (column.key === key ? { ...column, ...patch } : column)))
  const add = () => setColumns((current) => [...current.filter(() => true), { key: `new-${Date.now()}`, code: "", name: "", max: "", is_exam: false }])
  const remove = (column: DraftColumn) => {
    if (column.id && !window.confirm(`Remove ${column.name || column.code}? This only works if no scores have been entered in it.`)) return
    setColumns((current) => current.filter((item) => item.key !== column.key))
  }

  const save = async () => {
    if (problems.length) { setNotice({ tone: "error", text: problems.join(". ") + "." }); return }
    if (!window.confirm("Save the score columns? Teachers will see the new columns on every score sheet.")) return
    setSaving(true); setNotice(null)
    try {
      const result = await bffClient.action<{ components: ScoreComponent[] }>("admin-assessment-components-save", {
        payload: { components: columns.map((column) => ({ ...(column.id ? { id: column.id } : {}), code: column.code, name: column.name.trim(), max_score: Number(column.max), is_exam: column.is_exam })) },
      })
      setSaved(result.components ?? [])
      setColumns(toDraft(result.components ?? []))
      setNotice({ tone: "success", text: "Score columns saved." })
    } catch (reason) { setNotice({ tone: "error", text: detailsText(errorInfo(reason, "The score columns could not be saved.")) }) }
    finally { setSaving(false) }
  }

  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold text-gray-900">Score columns</h2>
      <p className="mb-4 text-sm text-gray-500">The continuous assessments and examination that make up each subject&apos;s score. Their maximums must add up to 100. A column that already has scores cannot be removed, and its maximum cannot go below a recorded score.</p>
      {error && !saved ? <ErrorPanel error={error} onRetry={() => void load()} /> : !saved ? <LoadingPanel label="Loading score columns…" /> : (
        <div className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
          <div className="hidden grid-cols-[110px_1fr_90px_80px_40px] gap-3 px-1 text-xs font-medium text-gray-500 sm:grid">
            <span>Short code</span><span>Name</span><span>Maximum</span><span>Exam</span><span />
          </div>
          {columns.map((column) => (
            <div key={column.key} className="grid grid-cols-2 gap-3 sm:grid-cols-[110px_1fr_90px_80px_40px] sm:items-center">
              <input aria-label="Short code" value={column.code} onChange={(event) => update(column.key, { code: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) })} placeholder="CA1" className="rounded-xl border border-[#D9C6B2] px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
              <input aria-label="Name" value={column.name} onChange={(event) => update(column.key, { name: event.target.value.slice(0, 40) })} placeholder="First CA" className="rounded-xl border border-[#D9C6B2] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
              <input aria-label="Maximum" inputMode="numeric" value={column.max} onChange={(event) => update(column.key, { max: event.target.value.replace(/[^0-9]/g, "").slice(0, 3) })} placeholder="20" className="rounded-xl border border-[#D9C6B2] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={column.is_exam} onChange={(event) => update(column.key, { is_exam: event.target.checked })} className="h-4 w-4 accent-[#B22234]" /> Exam</label>
              <button type="button" onClick={() => remove(column)} disabled={columns.length <= 1} aria-label="Remove column" className="justify-self-start rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <button type="button" onClick={add} disabled={columns.length >= 6} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><Plus className="h-4 w-4" /> Add column</button>
              <span className={`text-sm font-semibold tabular-nums ${total === 100 ? "text-green-700" : "text-red-700"}`}>Total {total} / 100</span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setColumns(toDraft(saved)); setNotice(null) }} disabled={!dirty || saving} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">Undo</button>
              <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save columns
              </button>
            </div>
          </div>
          {dirty && problems.length ? <Notice tone="warning">{problems.join(". ")}.</Notice> : null}
          {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
        </div>
      )}
    </section>
  )
}
