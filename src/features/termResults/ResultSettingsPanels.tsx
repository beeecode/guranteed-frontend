"use client"

/**
 * Academic Settings panels for term report cards (API migration 017): the grade scale
 * (WAEC A1–F9 by default) and the class teacher of each class.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { LoaderCircle, Plus, Save, Trash2, UserCheck, Users } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { EmptyPanel, ErrorPanel, LoadingPanel, Notice, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { RESULTS_NOT_READY, RESULTS_NOT_READY_TITLE } from "./messages"
import type { ClassTeacherRow, GradeBand } from "./types"

interface DraftBand { key: string; grade: string; min: string; remark: string }
const WAEC: GradeBand[] = [
  { grade: "A1", min_score: 75, remark: "Excellent" }, { grade: "B2", min_score: 70, remark: "Very Good" }, { grade: "B3", min_score: 65, remark: "Good" },
  { grade: "C4", min_score: 60, remark: "Credit" }, { grade: "C5", min_score: 55, remark: "Credit" }, { grade: "C6", min_score: 50, remark: "Credit" },
  { grade: "D7", min_score: 45, remark: "Pass" }, { grade: "E8", min_score: 40, remark: "Pass" }, { grade: "F9", min_score: 0, remark: "Fail" },
]
const toDraft = (bands: GradeBand[]): DraftBand[] => [...bands].sort((a, b) => b.min_score - a.min_score).map((band, index) => ({ key: `${band.grade}-${index}`, grade: band.grade, min: String(band.min_score), remark: band.remark }))
const comparable = (rows: DraftBand[]) => JSON.stringify(rows.map(({ grade, min, remark }) => [grade.trim().toUpperCase(), Number(min), remark.trim()]))
const detailsText = (info: ErrorInfo) => {
  const details = Array.isArray(info.details) ? (info.details as Array<{ issue?: string }>) : []
  return details.length ? `${info.message} ${details.map((item) => item.issue).filter(Boolean).join("; ")}.` : info.message
}
const input = "rounded-xl border border-[#D9C6B2] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30"

export function GradeScalePanel() {
  const [saved, setSaved] = useState<GradeBand[] | null>(null)
  const [rows, setRows] = useState<DraftBand[]>([])
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const result = await bffClient.action<{ bands: GradeBand[] }>("admin-grade-scale")
      setSaved(result.bands ?? []); setRows(toDraft(result.bands ?? [])); setError(null)
    } catch (reason) { setError(errorInfo(reason, "The grade scale could not be loaded.", RESULTS_NOT_READY)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const dirty = useMemo(() => saved !== null && comparable(rows) !== comparable(toDraft(saved)), [rows, saved])
  const problems = useMemo(() => {
    const list: string[] = []
    rows.forEach((row, index) => {
      if (!/^[A-Z][A-Z0-9+-]{0,3}$/.test(row.grade.trim().toUpperCase())) list.push(`Band ${index + 1}: the grade must be 1–4 characters starting with a letter`)
      const min = Number(row.min)
      if (row.min.trim() === "" || !Number.isFinite(min) || min < 0 || min > 100 || Math.round(min * 100) !== min * 100) list.push(`Band ${index + 1}: the minimum must be a number from 0 to 100`)
      if (!row.remark.trim() || row.remark.trim().length > 30) list.push(`Band ${index + 1}: the remark must be 1–30 characters`)
    })
    const grades = rows.map((row) => row.grade.trim().toUpperCase())
    const mins = rows.map((row) => Number(row.min))
    if (new Set(grades).size !== grades.length) list.push("Each band needs a different grade")
    if (new Set(mins).size !== mins.length) list.push("Each band needs a different minimum")
    if (!mins.includes(0)) list.push("One band must start at 0 so every score gets a grade")
    if (rows.length === 0) list.push("Keep at least one band")
    return list
  }, [rows])

  const update = (key: string, patch: Partial<DraftBand>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const save = async () => {
    if (problems.length) { setNotice({ tone: "error", text: problems.join(". ") + "." }); return }
    if (!window.confirm("Save the grade scale? Grades on every broadsheet and report card (including released ones) follow the new scale.")) return
    setSaving(true); setNotice(null)
    try {
      const result = await bffClient.action<{ bands: GradeBand[] }>("admin-grade-scale-save", { payload: { bands: rows.map((row) => ({ grade: row.grade.trim().toUpperCase(), min_score: Number(row.min), remark: row.remark.trim() })) } })
      setSaved(result.bands ?? []); setRows(toDraft(result.bands ?? []))
      setNotice({ tone: "success", text: "Grade scale saved." })
    } catch (reason) { setNotice({ tone: "error", text: detailsText(errorInfo(reason, "The grade scale could not be saved.", RESULTS_NOT_READY)) }) }
    finally { setSaving(false) }
  }

  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold text-gray-900">Grade scale</h2>
      <p className="mb-4 text-sm text-gray-500">A subject total (out of 100) or a student&apos;s average gets the grade of the highest band it reaches. One band must start at 0.</p>
      {error && !saved ? <ErrorPanel error={error} onRetry={() => void load()} notReadyTitle={RESULTS_NOT_READY_TITLE} /> : !saved ? <LoadingPanel label="Loading grade scale…" /> : (
        <div className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
          <div className="hidden grid-cols-[100px_120px_1fr_40px] gap-3 px-1 text-xs font-medium text-gray-500 sm:grid">
            <span>Grade</span><span>From (min score)</span><span>Remark</span><span />
          </div>
          {rows.map((row) => (
            <div key={row.key} className="grid grid-cols-[1fr_1fr_40px] gap-3 sm:grid-cols-[100px_120px_1fr_40px] sm:items-center">
              <input aria-label="Grade" value={row.grade} onChange={(event) => update(row.key, { grade: event.target.value.toUpperCase().replace(/[^A-Z0-9+-]/g, "").slice(0, 4) })} placeholder="A1" className={`${input} font-mono`} />
              <input aria-label="Minimum score" inputMode="decimal" value={row.min} onChange={(event) => update(row.key, { min: event.target.value.replace(/[^0-9.]/g, "").slice(0, 6) })} placeholder="75" className={`${input} tabular-nums`} />
              <button type="button" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} disabled={rows.length <= 1} aria-label="Remove band" className="justify-self-start rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 sm:order-last"><Trash2 className="h-4 w-4" /></button>
              <input aria-label="Remark" value={row.remark} onChange={(event) => update(row.key, { remark: event.target.value.slice(0, 30) })} placeholder="Excellent" className={`${input} col-span-3 sm:col-span-1`} />
            </div>
          ))}
          <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setRows((current) => [...current, { key: `new-${Date.now()}`, grade: "", min: "", remark: "" }])} disabled={rows.length >= 15} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><Plus className="h-4 w-4" /> Add band</button>
              <button type="button" onClick={() => { if (window.confirm("Replace the bands on screen with the WAEC scale (A1–F9)? Nothing is saved until you press Save.")) setRows(toDraft(WAEC)) }} className="rounded-xl px-3 py-2 text-sm font-medium text-[#B22234] hover:underline">Use WAEC A1–F9</button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setRows(toDraft(saved)); setNotice(null) }} disabled={!dirty || saving} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">Undo</button>
              <button type="button" onClick={() => void save()} disabled={!dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save grade scale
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

interface Level { id: number; code: string; name: string; is_active: boolean; sort_order: number }
interface TeacherOption { id: string; full_name: string; is_active: boolean }

export function ClassTeachersPanel() {
  const [data, setData] = useState<{ levels: Level[]; teachers: TeacherOption[]; rows: ClassTeacherRow[] } | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      const [levels, teachers, classTeachers] = await Promise.all([
        bffClient.action<{ levels?: Level[] }>("admin-class-levels"),
        bffClient.action<{ teachers?: TeacherOption[] }>("admin-teachers-list"),
        bffClient.action<{ class_teachers?: ClassTeacherRow[] }>("admin-class-teachers"),
      ])
      setData({
        levels: [...(levels.levels ?? [])].filter((level) => level.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
        teachers: [...(teachers.teachers ?? [])].sort((a, b) => a.full_name.localeCompare(b.full_name)),
        rows: classTeachers.class_teachers ?? [],
      })
      setError(null)
    } catch (reason) { setError(errorInfo(reason, "Class teachers could not be loaded.", RESULTS_NOT_READY)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const assign = async (level: Level, teacherId: string) => {
    const teacher = data?.teachers.find((item) => item.id === teacherId)
    setBusy(level.id); setNotice(null)
    try {
      await bffClient.action("admin-class-teacher-set", { payload: { class_level_id: level.id, teacher_id: teacherId || null } })
      setData((current) => current ? {
        ...current,
        rows: [...current.rows.filter((row) => row.class_level_id !== level.id), ...(teacher ? [{ class_level_id: level.id, teacher: { id: teacher.id, full_name: teacher.full_name, is_active: teacher.is_active } }] : [])],
      } : current)
      setNotice({ tone: "success", text: teacher ? `${teacher.full_name} is now the class teacher of ${level.name}.` : `${level.name} no longer has a class teacher.` })
    } catch (reason) { setNotice({ tone: "error", text: errorInfo(reason, "The class teacher could not be changed.", RESULTS_NOT_READY).message }) }
    finally { setBusy(null) }
  }

  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold text-gray-900">Class teachers</h2>
      <p className="mb-4 text-sm text-gray-500">The class teacher sees the class broadsheet in the teacher portal and writes the class teacher&apos;s comment on each report card. One per class.</p>
      {error && !data ? <ErrorPanel error={error} onRetry={() => void load()} notReadyTitle={RESULTS_NOT_READY_TITLE} /> : !data ? <LoadingPanel label="Loading class teachers…" /> : data.levels.length === 0 ? (
        <EmptyPanel icon={<Users className="h-6 w-6" />} title="No active classes" message="Add or activate a class first." />
      ) : (
        <div className="space-y-3">
          {data.teachers.filter((teacher) => teacher.is_active).length === 0 ? <Notice tone="warning">There are no active teacher accounts yet. Create teachers on the Teachers page first.</Notice> : null}
          {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
          <div className="divide-y divide-gray-50 rounded-3xl bg-white shadow-sm">
            {data.levels.map((level) => {
              const current = data.rows.find((row) => row.class_level_id === level.id)?.teacher ?? null
              return (
                <div key={level.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <UserCheck className={`h-4 w-4 ${current ? "text-green-600" : "text-gray-300"}`} />
                    <span className="text-sm font-medium text-gray-900">{level.name}</span>
                    {current && !current.is_active ? <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">teacher deactivated</span> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    {busy === level.id ? <LoaderCircle className="h-4 w-4 animate-spin text-gray-400" /> : null}
                    <select aria-label={`Class teacher of ${level.name}`} value={current?.id ?? ""} disabled={busy !== null} onChange={(event) => void assign(level, event.target.value)} className="w-full rounded-xl border border-[#D9C6B2] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:opacity-60 sm:w-64">
                      <option value="">No class teacher</option>
                      {data.teachers.filter((teacher) => teacher.is_active || teacher.id === current?.id).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}{teacher.is_active ? "" : " (deactivated)"}</option>)}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
