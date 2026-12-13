"use client"

/**
 * Choose a term, class and subject, then enter scores (teacher portal and admin). Teachers
 * only see the class+subject pairs assigned to them; admins see every class and subject.
 * The choice is kept in the address (?term_id&class_level_id&subject_id) so a refresh or a
 * link from the dashboard opens the same sheet.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { BookOpen, CalendarDays, ClipboardList } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { ScoreSheet } from "./ScoreSheet"
import type { ScoreComponent } from "./sheetModel"
import { EmptyPanel, ErrorPanel, LoadingPanel, errorInfo, type ErrorInfo } from "./ui"

export interface ContextTerm { id: number; session_id: number; term_number: number; name: string; is_current: boolean }
export interface ContextSession { id: number; name: string; terms: ContextTerm[] }
export interface Assignment { class_level_id: number; subject_id: number; class_level: { id: number; code: string; name: string } | null; subject: { id: number; name: string } | null; student_count: number; completed_count: number }
export interface ScoreContext {
  role: "admin" | "teacher"
  sessions: ContextSession[]
  current_term: (ContextTerm & { session_name: string | null }) | null
  components: ScoreComponent[]
  class_levels: Array<{ id: number; code: string; name: string }>
  subjects: Array<{ id: number; name: string }>
  assignments: Assignment[]
}

const positive = (value: string | null) => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}
const selectClass = "w-full rounded-xl border border-[#D9C6B2] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30"

export function ScoreEntryWorkspace({ portal }: { portal: "teacher" | "admin" }) {
  const [context, setContext] = useState<ScoreContext | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [termId, setTermId] = useState<number | null>(null)
  const [classLevelId, setClassLevelId] = useState<number | null>(null)
  const [subjectId, setSubjectId] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    setContext(null)
    try {
      const result = await bffClient.action<ScoreContext>("scores-context")
      const query = new URLSearchParams(window.location.search)
      setContext(result)
      setTermId(positive(query.get("term_id")) ?? result.current_term?.id ?? null)
      const queryClass = positive(query.get("class_level_id"))
      const querySubject = positive(query.get("subject_id"))
      const allowed = result.role === "admin"
        ? Boolean(queryClass && querySubject && result.class_levels.some((level) => level.id === queryClass) && result.subjects.some((subject) => subject.id === querySubject))
        : result.assignments.some((item) => item.class_level_id === queryClass && item.subject_id === querySubject)
      if (allowed) { setClassLevelId(queryClass); setSubjectId(querySubject) }
      else if (result.role === "teacher" && result.assignments.length === 1) { setClassLevelId(result.assignments[0]!.class_level_id); setSubjectId(result.assignments[0]!.subject_id) }
    } catch (reason) { setError(errorInfo(reason, "Score entry could not be opened.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  // Keep the selection in the address bar without adding history entries.
  useEffect(() => {
    if (!context) return
    const query = new URLSearchParams()
    if (termId && termId !== context.current_term?.id) query.set("term_id", String(termId))
    if (classLevelId) query.set("class_level_id", String(classLevelId))
    if (subjectId) query.set("subject_id", String(subjectId))
    const next = `${window.location.pathname}${query.toString() ? `?${query}` : ""}`
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next)
  }, [context, termId, classLevelId, subjectId])

  const confirmLeave = () => !dirty || window.confirm("You have unsaved scores on this sheet. Switch without saving?")
  const terms = useMemo(() => (context?.sessions ?? []).flatMap((session) => session.terms.map((term) => ({ ...term, label: `${term.name}, ${session.name}${term.is_current ? " (current)" : ""}` }))), [context])

  if (error) return <ErrorPanel error={error} onRetry={() => void load()} />
  if (!context) return <LoadingPanel label="Loading score entry…" />

  if (terms.length === 0) {
    return (
      <EmptyPanel
        icon={<CalendarDays className="h-6 w-6" />}
        title="No academic session yet"
        message={portal === "admin" ? "Create the academic session (for example 2026/2027) and choose the current term before entering scores." : "The administrator has not created the academic session and term yet. Scores can be entered once they do."}
        action={portal === "admin" ? <Link href="/admin/academic" className="inline-flex rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]">Open Academic Settings</Link> : undefined}
      />
    )
  }
  if (context.role === "teacher" && context.assignments.length === 0) {
    return <EmptyPanel icon={<BookOpen className="h-6 w-6" />} title="No classes assigned yet" message="The administrator has not assigned any class and subject to you. Once they do, your classes appear here." />
  }
  if (context.components.length === 0) {
    return <EmptyPanel icon={<ClipboardList className="h-6 w-6" />} title="No score columns" message="The score columns (for example CA1, CA2 and Exam) have not been set up. Please tell the administrator." />
  }

  const pairValue = classLevelId && subjectId ? `${classLevelId}:${subjectId}` : ""
  const ready = termId && classLevelId && subjectId

  return (
    <div className="space-y-5">
      <section className="grid gap-4 rounded-3xl bg-white p-5 shadow-sm md:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-gray-700">Term</span>
          <select className={selectClass} value={termId ?? ""} onChange={(event) => { if (confirmLeave()) setTermId(positive(event.target.value)) }}>
            {termId ? null : <option value="">Choose a term</option>}
            {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
          </select>
        </label>
        {context.role === "teacher" ? (
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-gray-700">Class and subject</span>
            <select className={selectClass} value={pairValue} onChange={(event) => {
              if (!confirmLeave()) return
              const [level, subject] = event.target.value.split(":")
              setClassLevelId(positive(level ?? null)); setSubjectId(positive(subject ?? null))
            }}>
              <option value="">Choose a class and subject</option>
              {context.assignments.map((item) => (
                <option key={`${item.class_level_id}:${item.subject_id}`} value={`${item.class_level_id}:${item.subject_id}`}>
                  {item.class_level?.name ?? `Class ${item.class_level_id}`} · {item.subject?.name ?? `Subject ${item.subject_id}`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">Class</span>
              <select className={selectClass} value={classLevelId ?? ""} onChange={(event) => { if (confirmLeave()) setClassLevelId(positive(event.target.value)) }}>
                <option value="">Choose a class</option>
                {context.class_levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">Subject</span>
              <select className={selectClass} value={subjectId ?? ""} onChange={(event) => { if (confirmLeave()) setSubjectId(positive(event.target.value)) }}>
                <option value="">Choose a subject</option>
                {context.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </label>
          </>
        )}
      </section>

      {ready ? (
        <ScoreSheet key={`${termId}-${classLevelId}-${subjectId}`} termId={termId} classLevelId={classLevelId} subjectId={subjectId} onDirtyChange={setDirty} />
      ) : (
        <EmptyPanel icon={<ClipboardList className="h-6 w-6" />} title="Choose a sheet" message={context.role === "teacher" ? "Choose the term and one of your classes to start entering scores." : "Choose the term, class and subject to view or enter scores."} />
      )}
    </div>
  )
}
