"use client"

/** Teacher home: the current term and each assigned class+subject with its progress. */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import type { ScoreContext } from "@/features/scores/ScoreEntryWorkspace"
import { EmptyPanel, ErrorPanel, LoadingPanel, errorInfo, type ErrorInfo } from "@/features/scores/ui"

export function TeacherDashboard() {
  const [context, setContext] = useState<ScoreContext | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setContext(null)
    try { setContext(await bffClient.action<ScoreContext>("scores-context")) }
    catch (reason) { setError(errorInfo(reason, "Your classes could not be loaded.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  if (error) return <ErrorPanel error={error} onRetry={() => void load()} />
  if (!context) return <LoadingPanel label="Loading your classes…" />

  const term = context.current_term
  const columns = context.components.map((component) => `${component.code} ${component.max_score}`).join(" + ")
  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-3xl bg-[#1F3A2E] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15"><CalendarDays className="h-6 w-6" /></div>
          <div>
            <div className="text-xs uppercase tracking-widest text-white/60">Current term</div>
            <div className="font-heading text-xl font-bold">{term ? `${term.name}${term.session_name ? `, ${term.session_name}` : ""}` : "Not set yet"}</div>
            {columns ? <div className="mt-0.5 text-xs text-white/60">Score columns: {columns}</div> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {term ? (
            <Link href="/teacher/results" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Class results</Link>
          ) : null}
          {term && context.assignments.length ? (
            <Link href="/teacher/scores" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#1F3A2E] hover:bg-gray-100">Enter scores <ArrowRight className="h-4 w-4" /></Link>
          ) : null}
        </div>
      </section>

      {!term ? (
        <EmptyPanel icon={<CalendarDays className="h-6 w-6" />} title="The current term has not been set" message="The administrator needs to create the academic session and choose the current term. Your classes are listed below; scores can be entered once the term is set." />
      ) : null}

      <section>
        <h2 className="mb-3 font-heading text-lg font-bold text-gray-900">My classes and subjects</h2>
        {context.assignments.length === 0 ? (
          <EmptyPanel icon={<BookOpen className="h-6 w-6" />} title="No classes assigned yet" message="The administrator has not assigned any class and subject to you. Once they do, they appear here." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {context.assignments.map((item) => {
              const total = item.student_count
              const done = Math.min(item.completed_count, total)
              const percent = total ? Math.round((done / total) * 100) : 0
              const href = `/teacher/scores?class_level_id=${item.class_level_id}&subject_id=${item.subject_id}`
              return (
                <Link key={`${item.class_level_id}:${item.subject_id}`} href={href} className="group rounded-3xl bg-white p-5 shadow-sm transition hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-heading text-base font-bold text-gray-900">{item.subject?.name ?? `Subject ${item.subject_id}`}</div>
                      <div className="text-sm text-gray-500">{item.class_level?.name ?? `Class ${item.class_level_id}`}</div>
                    </div>
                    {total && done === total ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <ArrowRight className="h-5 w-5 text-gray-300 transition group-hover:text-[#1F3A2E]" />}
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-500" style={{ width: `${percent}%` }} /></div>
                  <div className="mt-2 text-xs text-gray-500">
                    {total === 0 ? "No students in this class yet" : term ? `${done} of ${total} students complete this term` : `${total} students`}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
