"use client"

/**
 * The student's term report cards (API migrations 017–019; no positions, client decision
 * 2026-12-16): the terms the school has released,
 * and the report card of the chosen term (?term=ID) with printing. Only the student's own
 * results and class-level statistics come from the server.
 */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ChevronRight, FileText, LoaderCircle, Printer, RefreshCw } from "lucide-react"
import { SimplePortalHeader } from "@/components/layout/SimplePortalHeader"
import { bffClient } from "@/lib/api/bffClient"
import { errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { POPUP_BLOCKED_MESSAGE, printReportCards } from "./printReportCards"
import { averagePercent, daysAbsent, formatScore, formatTermDate, reportCardFromStudentReport, termLabel } from "./reportCard"
import type { StudentReport, StudentReportListItem } from "./types"

const STUDENT_NOT_READY = "Report cards are not available yet. Please check again later."
const dateOf = (value: string | null) => (value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "")
const positive = (value: string | null) => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-3xl bg-white p-8 text-center shadow-sm">{children}</div>
}
function Failure({ error, onRetry }: { error: ErrorInfo; onRetry: () => void }) {
  return (
    <Panel>
      <h2 className="font-heading text-lg font-bold text-gray-900">{error.code === "FEATURE_NOT_READY" ? "Report cards are not available yet" : "This could not be loaded"}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">{error.message}</p>
      <button type="button" onClick={onRetry} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]"><RefreshCw className="h-4 w-4" /> Try again</button>
    </Panel>
  )
}
function Loading({ label }: { label: string }) {
  return <Panel><LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin text-[#B22234]" /><p className="text-sm text-gray-500" aria-busy="true">{label}</p></Panel>
}

export function StudentReportCards() {
  const [termId, setTermId] = useState<number | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => { setTermId(positive(new URLSearchParams(window.location.search).get("term"))); setReady(true) }, 0)
    const onPop = () => setTermId(positive(new URLSearchParams(window.location.search).get("term")))
    window.addEventListener("popstate", onPop)
    return () => { window.clearTimeout(timer); window.removeEventListener("popstate", onPop) }
  }, [])
  const open = (id: number | null) => {
    window.history.pushState(window.history.state, "", id ? `${window.location.pathname}?term=${id}` : window.location.pathname)
    setTermId(id)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="min-h-screen bg-[#F9F5F1]">
      <SimplePortalHeader title="Report Cards" maxWidthClassName="max-w-4xl" backLinkClassName="flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#8B0000] transition-colors" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        {!ready ? <Loading label="Loading…" /> : termId ? <ReportView key={termId} termId={termId} onBack={() => open(null)} /> : <ReportList onOpen={open} />}
      </main>
    </div>
  )
}

function ReportList({ onOpen }: { onOpen: (termId: number) => void }) {
  const [reports, setReports] = useState<StudentReportListItem[] | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try { setReports((await bffClient.action<{ reports: StudentReportListItem[] }>("student-term-results")).reports ?? []) }
    catch (reason) { setError(errorInfo(reason, "Your report cards could not be loaded.", STUDENT_NOT_READY)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  if (error) return <Failure error={error} onRetry={() => { setReports(null); void load() }} />
  if (!reports) return <Loading label="Loading your report cards…" />
  if (reports.length === 0) {
    return (
      <Panel>
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0F0] text-[#B22234]"><FileText className="h-6 w-6" /></div>
        <h2 className="font-heading text-lg font-bold text-gray-900">No report cards yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">Your term report card appears here once the school releases it.</p>
      </Panel>
    )
  }
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
      {reports.map((report) => (
        <button key={`${report.term_id}-${report.class_level.id}`} type="button" onClick={() => onOpen(report.term_id)} className="flex w-full items-center gap-4 border-b border-gray-50 px-5 py-4 text-left last:border-b-0 hover:bg-[#FFFBF7]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0F0] text-[#B22234]"><FileText className="h-5 w-5" /></div>
          <div className="flex-1">
            <div className="font-medium text-gray-900">{report.term_name}{report.session_name ? `, ${report.session_name}` : ""}</div>
            <div className="text-xs text-gray-500">{report.class_level.name ?? ""}{report.released_at ? ` · Released ${dateOf(report.released_at)}` : ""}</div>
          </div>
          <ChevronRight className="h-5 w-5 text-gray-300" />
        </button>
      ))}
    </div>
  )
}

function ReportView({ termId, onBack }: { termId: number; onBack: () => void }) {
  const [report, setReport] = useState<StudentReport | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [printError, setPrintError] = useState("")
  const load = useCallback(async () => {
    setError(null)
    try { setReport((await bffClient.action<{ report: StudentReport }>("student-term-report", { params: { termId } })).report) }
    catch (reason) {
      const info = errorInfo(reason, "This report card could not be loaded.", STUDENT_NOT_READY)
      setError(info.code === "NOT_RELEASED" ? { ...info, message: "This report card is not available. The school may not have released it yet, or has withdrawn it for correction." } : info)
    }
  }, [termId])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const back = <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#8B0000]"><ArrowLeft className="h-4 w-4" /> All report cards</button>
  if (error) return <>{back}<Failure error={error} onRetry={() => { setReport(null); void load() }} /></>
  if (!report) return <>{back}<Loading label="Loading your report card…" /></>

  const { student } = report
  const columns = [...report.components].sort((a, b) => a.sort_order - b.sort_order)
  const subjects = report.subjects.filter((subject) => student.subjects[subject.id])
  const print = () => {
    setPrintError("")
    if (!printReportCards([reportCardFromStudentReport(report)], `${student.full_name} ${termLabel(report.term)} report card`)) setPrintError(POPUP_BLOCKED_MESSAGE)
  }
  const tiles = [
    ["Total score", `${formatScore(student.total)}${student.subject_count ? ` / ${student.subject_count * report.max_total}` : ""}`],
    ["Average", averagePercent(student.average, report.max_total)],
    ["Overall grade", `${student.grade ?? "—"}${student.remark ? ` · ${student.remark}` : ""}`],
  ]
  const settings = report.settings ?? { school_days: null, next_term_begins: null }
  const traits = report.rating_traits ?? []
  const scale = report.rating_scale ?? []
  const ratings = student.ratings ?? {}
  const label = (value: number | undefined) => value ?? "—"
  const absent = daysAbsent(settings.school_days, student.days_present ?? null)
  const nextTerm = formatTermDate(settings.next_term_begins)
  const ratingGroups = ([["behaviour", "Behaviour & Attitude"], ["skills", "Practical Skills"]] as const)
    .map(([group, title]) => ({ group, title, traits: traits.filter((trait) => trait.group === group) }))
    .filter((entry) => entry.traits.length > 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        <button type="button" onClick={print} className="mb-4 inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-[#8B0000]"><Printer className="h-4 w-4" /> Print / save as PDF</button>
      </div>
      {printError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{printError}</p> : null}
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex items-start gap-4">
          {student.photo ? (
            <img src={student.photo} alt="" className="h-20 w-16 shrink-0 rounded-lg border border-gray-200 object-cover" />
          ) : null}
          <div>
            <h2 className="font-heading text-lg font-bold text-gray-900">{termLabel(report.term)}</h2>
            <p className="text-sm text-gray-500">{student.full_name} · {report.class_level.name}</p>
            {student.admission_no ? <p className="text-sm text-gray-500">Admission no. {student.admission_no}</p> : null}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {tiles.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#F9F5F1] px-4 py-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-0.5 font-heading text-base font-bold text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="overflow-x-auto rounded-3xl bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="px-4 py-3">Subject</th>
              {columns.map((column) => <th key={column.id} className="px-3 py-3 text-right">{column.code}<div className="font-normal normal-case text-gray-400">/{column.max_score}</div></th>)}
              <th className="px-3 py-3 text-right">Total<div className="font-normal normal-case text-gray-400">/{report.max_total}</div></th>
              <th className="px-3 py-3 text-center">Grade</th>
              <th className="px-3 py-3 text-center">Teacher&apos;s remark</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => {
              const result = student.subjects[subject.id]!
              return (
                <tr key={subject.id} className="border-b border-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{subject.name}</td>
                  {columns.map((column) => <td key={column.id} className="px-3 py-3 text-right tabular-nums">{formatScore(result.scores[column.id])}</td>)}
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatScore(result.total)}{result.complete ? "" : "*"}</td>
                  <td className="px-3 py-3 text-center font-semibold text-[#8B0000]">{result.grade ?? "—"}</td>
                  <td className="px-3 py-3 text-center text-gray-600">{result.remark ?? "—"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {subjects.some((subject) => !student.subjects[subject.id]!.complete) ? <p className="px-4 py-3 text-xs text-gray-500">* Not every score was recorded for this subject; the total is of the scores recorded.</p> : null}
      </section>
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">Attendance</h3>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          {([["School days", settings.school_days], ["Days present", student.days_present ?? null], ["Days absent", absent]] as const).map(([title, value]) => (
            <div key={title} className="rounded-2xl bg-[#F9F5F1] px-4 py-3">
              <dt className="text-xs text-gray-500">{title}</dt>
              <dd className="mt-0.5 font-heading text-base font-bold text-gray-900">{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
      {ratingGroups.length ? (
        <section className="grid gap-4 md:grid-cols-2">
          {ratingGroups.map((entry) => (
            <div key={entry.group} className="overflow-hidden rounded-3xl bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead><tr className="bg-[#0B2A6F] text-xs font-semibold text-white"><th className="px-5 py-2 text-left">{entry.title}</th><th className="px-5 py-2 text-right">RATING</th></tr></thead>
                <tbody>
                  {entry.traits.map((trait) => (
                    <tr key={trait.key} className="border-b border-gray-50 last:border-b-0">
                      <td className="px-5 py-2.5 text-gray-700">{trait.label}</td>
                      <td className="px-5 py-2.5 text-right font-medium text-gray-900">{label(ratings[trait.key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      ) : null}
      {ratingGroups.length ? <p className="text-center text-sm text-gray-600"><strong>Ratings:</strong> {scale.map((level) => `${level.value} ${level.label}`).join("  •  ")}</p> : null}
      <section className="grid gap-4 md:grid-cols-2">
        {([["Class teacher's comment", student.class_teacher_comment, report.class_teacher?.full_name], ["Head teacher's comment", student.principal_comment, null]] as const).map(([label, text, by]) => (
          <div key={label} className="rounded-3xl bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-900">{label}{by ? <span className="ml-1 font-normal text-gray-400">({by})</span> : null}</h3>
            <p className="mt-2 text-sm leading-6 text-gray-700">{text || <span className="text-gray-400">No comment.</span>}</p>
          </div>
        ))}
      </section>
      <section className="rounded-3xl bg-white p-5 text-sm text-gray-700 shadow-sm">
        <strong className="text-gray-900">Next term begins:</strong> {nextTerm ?? <span className="text-gray-400">to be announced</span>}
      </section>
      <p className="text-center text-xs text-gray-400"><Link href="/student/results" className="hover:text-[#8B0000]">See CBT exam results</Link></p>
    </div>
  )
}
