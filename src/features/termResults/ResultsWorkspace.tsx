"use client"

/**
 * Term results (API migration 017) for administrators and class teachers: choose a term and
 * a class, then see the broadsheet, write report card comments, print report cards and (admin)
 * release the results to students. The choice is kept in the address (?term_id&class_level_id).
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CalendarDays, School, Users } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { EmptyPanel, ErrorPanel, LoadingPanel, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { BroadsheetView } from "./BroadsheetView"
import { RESULTS_NOT_READY, RESULTS_NOT_READY_TITLE } from "./messages"
import type { ResultsContext } from "./types"


const positive = (value: string | null) => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}
const selectClass = "w-full rounded-xl border border-[#D9C6B2] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30"

export function ResultsWorkspace({ portal }: { portal: "teacher" | "admin" }) {
  const [context, setContext] = useState<ResultsContext | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [termId, setTermId] = useState<number | null>(null)
  const [classLevelId, setClassLevelId] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    setContext(null)
    try {
      const result = await bffClient.action<ResultsContext>("results-context")
      const query = new URLSearchParams(window.location.search)
      const terms = result.sessions.flatMap((session) => session.terms)
      const queryTerm = positive(query.get("term_id"))
      const queryClass = positive(query.get("class_level_id"))
      setContext(result)
      setTermId(queryTerm && terms.some((term) => term.id === queryTerm) ? queryTerm : result.current_term?.id ?? terms[0]?.id ?? null)
      if (queryClass && result.class_levels.some((level) => level.id === queryClass)) setClassLevelId(queryClass)
      else if (result.class_levels.length === 1) setClassLevelId(result.class_levels[0]!.id)
    } catch (reason) { setError(errorInfo(reason, "Term results could not be opened.", RESULTS_NOT_READY)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!context) return
    const query = new URLSearchParams()
    if (termId && termId !== context.current_term?.id) query.set("term_id", String(termId))
    if (classLevelId) query.set("class_level_id", String(classLevelId))
    const next = `${window.location.pathname}${query.toString() ? `?${query}` : ""}`
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next)
  }, [context, termId, classLevelId])

  const terms = useMemo(() => (context?.sessions ?? []).flatMap((session) => session.terms.map((term) => ({ ...term, label: `${term.name}, ${session.name}${term.is_current ? " (current)" : ""}` }))), [context])
  const confirmLeave = () => !dirty || window.confirm("You have unsaved comments. Switch without saving them?")

  if (error) return <ErrorPanel error={error} onRetry={() => void load()} notReadyTitle={RESULTS_NOT_READY_TITLE} />
  if (!context) return <LoadingPanel label="Loading term results…" />

  if (terms.length === 0) {
    return (
      <EmptyPanel
        icon={<CalendarDays className="h-6 w-6" />}
        title="No academic session yet"
        message={portal === "admin" ? "Create the academic session and choose the current term first." : "The administrator has not created the academic session and term yet."}
        action={portal === "admin" ? <Link href="/admin/academic" className="inline-flex rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]">Open Academic Settings</Link> : undefined}
      />
    )
  }
  if (context.class_levels.length === 0) {
    return portal === "teacher" ? (
      <EmptyPanel icon={<Users className="h-6 w-6" />} title="You are not a class teacher" message="Only the class teacher of a class can see its results and write report card comments. Ask the administrator to make you the class teacher of your class (Academic Settings → Class teachers)." />
    ) : (
      <EmptyPanel icon={<School className="h-6 w-6" />} title="No active classes" message="Add or activate a class first." action={<Link href="/admin/classes" className="inline-flex rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]">Open Classes</Link>} />
    )
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-4 rounded-3xl bg-white p-5 shadow-sm md:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-gray-700">Term</span>
          <select className={selectClass} value={termId ?? ""} onChange={(event) => { if (confirmLeave()) setTermId(positive(event.target.value)) }}>
            {termId ? null : <option value="">Choose a term</option>}
            {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-gray-700">Class</span>
          <select className={selectClass} value={classLevelId ?? ""} onChange={(event) => { if (confirmLeave()) setClassLevelId(positive(event.target.value)) }}>
            <option value="">Choose a class</option>
            {context.class_levels.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}
          </select>
        </label>
      </section>

      {termId && classLevelId ? (
        <BroadsheetView key={`${termId}-${classLevelId}`} portal={portal} termId={termId} classLevelId={classLevelId} onDirtyChange={setDirty} />
      ) : (
        <EmptyPanel icon={<School className="h-6 w-6" />} title="Choose a class" message="Choose the term and class to see its broadsheet and report cards." />
      )}
    </div>
  )
}
