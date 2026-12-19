"use client"

/** One class and term: summary, term details, broadsheet / comments / attendance tabs, printing and (admin) release. */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowUpDown, ClipboardCheck, ClipboardPen, Eye, EyeOff, LoaderCircle, Lock, MessageSquareText, Printer, Table2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { EmptyPanel, ErrorPanel, Notice, SheetSkeleton, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { BroadsheetTable } from "./BroadsheetTable"
import { CommentsEditor } from "./CommentsEditor"
import { POPUP_BLOCKED_MESSAGE, printReportCardsAfter } from "./printReportCards"
import { RecordsEditor } from "./RecordsEditor"
import { ReleaseDialog } from "./ReleaseDialog"
import { SubjectOrderDialog } from "./SubjectOrderDialog"
import { TermDetailsPanel } from "./TermDetailsPanel"
import { formatScore, releaseCheck, reportCardFromBroadsheet, studentsWithResults, termLabel } from "./reportCard"
import { RESULTS_NOT_READY, RESULTS_NOT_READY_TITLE } from "./messages"
import type { Broadsheet, ReleaseState, ReportSettings, ReportStudent, SheetSignatures } from "./types"

const dateTime = (value: string | null) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "")

export function BroadsheetView({ portal, termId, classLevelId, onDirtyChange }: { portal: "teacher" | "admin"; termId: number; classLevelId: number; onDirtyChange: (dirty: boolean) => void }) {
  const [sheet, setSheet] = useState<Broadsheet | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const [tab, setTab] = useState<"broadsheet" | "comments" | "records">("broadsheet")
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null)
  const [releaseOpen, setReleaseOpen] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [commentsDirty, setCommentsDirty] = useState(false)
  const [recordsDirty, setRecordsDirty] = useState(false)
  const dirty = commentsDirty || recordsDirty

  const load = useCallback(async () => {
    setError(null)
    try {
      const result = await bffClient.action<{ broadsheet: Broadsheet }>("results-broadsheet", { params: { term_id: termId, class_level_id: classLevelId } })
      setSheet(result.broadsheet)
    } catch (reason) { setError(errorInfo(reason, "The broadsheet could not be loaded.", RESULTS_NOT_READY)) }
  }, [termId, classLevelId])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  const saveSettings = useCallback((settings: ReportSettings) => setSheet((current) => (current ? { ...current, settings } : current)), [])

  if (error && !sheet) return <ErrorPanel error={error} onRetry={() => { setError(null); void load() }} notReadyTitle={RESULTS_NOT_READY_TITLE} />
  if (!sheet) return <SheetSkeleton />

  const withResults = studentsWithResults(sheet)
  const released = sheet.release.released
  const scoresHref = `/${portal}/scores?class_level_id=${classLevelId}${sheet.term.is_current ? "" : `&term_id=${termId}`}`

  const print = (students: ReportStudent[], title: string) => {
    if (dirty && !window.confirm("You have unsaved changes. Report cards print with what is saved only. Print anyway?")) return
    // Passport photos (migration 019) and signatures and the stamp (migration 021) are loaded for
    // printing only. If either cannot be loaded the sheets still print, without them.
    void printReportCardsAfter(async () => {
      const problems: string[] = []
      const [photos, signatures] = await Promise.all([
        sheet.profiles_ready
          ? bffClient.action<{ photos: Record<string, string> }>("results-photos", { params: { term_id: termId, class_level_id: classLevelId } })
            .then((result) => result.photos ?? {})
            .catch((reason: unknown) => { problems.push(errorInfo(reason, "The passport photos could not be loaded.", RESULTS_NOT_READY).message); return {} as Record<string, string> })
          : Promise.resolve({} as Record<string, string>),
        bffClient.action<{ signatures: SheetSignatures }>("results-signatures", { params: { class_level_id: classLevelId } })
          .then((result) => result.signatures ?? null)
          .catch((reason: unknown) => {
            const info = errorInfo(reason, "The signatures could not be loaded.", "")
            if (info.code !== "FEATURE_NOT_READY") problems.push(info.message) // before migration 021: simply none
            return null
          }),
      ])
      if (problems.length) setNotice({ tone: "error", text: `${problems.join(" ")} The report sheets were opened without them.` })
      return students.map((student) => reportCardFromBroadsheet(sheet, student, photos[student.id] ?? null, signatures))
    }, title).then((opened) => { if (!opened) setNotice({ tone: "error", text: POPUP_BLOCKED_MESSAGE }) })
  }
  const printTitle = `${sheet.class_level.name} ${termLabel(sheet.term)} report cards`

  const setRelease = async (next: boolean) => {
    setReleasing(true); setNotice(null)
    try {
      const result = await bffClient.action<{ release: ReleaseState }>("admin-term-results-release", { payload: { term_id: termId, class_level_id: classLevelId, released: next } })
      setSheet((current) => (current ? { ...current, release: result.release } : current))
      setReleaseOpen(false)
      setNotice({ tone: "success", text: next ? `Released. Students of ${sheet.class_level.name} can now see their ${sheet.term.name} report cards. Scores and comments are locked.` : "Release withdrawn. Students can no longer see these report cards, and scores and comments can be edited again." })
    } catch (reason) {
      setNotice({ tone: "error", text: errorInfo(reason, next ? "The results could not be released." : "The release could not be withdrawn.", RESULTS_NOT_READY).message })
    } finally { setReleasing(false) }
  }
  const withdraw = () => {
    if (!window.confirm(`Withdraw the ${sheet.term.name} results of ${sheet.class_level.name}? Students will no longer see their report cards until you release them again.`)) return
    void setRelease(false)
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-gray-900">{sheet.class_level.name} · {termLabel(sheet.term)}</h2>
            <p className="mt-1 text-sm text-gray-500">Class teacher: {sheet.class_teacher?.full_name ?? <span className="text-amber-700">not chosen{portal === "admin" ? " (Academic Settings → Class teachers)" : ""}</span>}</p>
            <div className="mt-2">
              {released ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700"><Eye className="h-3.5 w-3.5" /> Released to students {dateTime(sheet.release.released_at)}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800"><EyeOff className="h-3.5 w-3.5" /> Not released: students cannot see these results</span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {sheet.subject_order_ready && sheet.subjects.length > 1 ? (
              <button type="button" onClick={() => setOrderOpen(true)} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400">
                <ArrowUpDown className="h-4 w-4" /> Arrange subjects
              </button>
            ) : null}
            <button type="button" onClick={() => print(withResults, printTitle)} disabled={withResults.length === 0} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">
              <Printer className="h-4 w-4" /> Print all report cards
            </button>
            {portal === "admin" ? (released ? (
              <button type="button" onClick={withdraw} disabled={releasing} className="inline-flex items-center gap-2 rounded-xl border-2 border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
                {releasing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <EyeOff className="h-4 w-4" />} Withdraw release
              </button>
            ) : (
              <button type="button" onClick={() => { if (!dirty || window.confirm("You have unsaved comments, attendance or ratings. Release without them?")) setReleaseOpen(true) }} disabled={releasing || withResults.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-4 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
                <Eye className="h-4 w-4" /> Release to students
              </button>
            )) : null}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Students with results", String(withResults.length)],
            ["Subjects", String(sheet.subjects.length)],
            ["Class average", sheet.class_average === null ? "—" : `${formatScore(sheet.class_average)} / ${sheet.max_total}`],
            ["Grade scale", sheet.grade_scale.map((band) => band.grade).join(" ") || "—"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#F9F5F1] px-4 py-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="mt-0.5 truncate font-heading text-base font-bold text-gray-900" title={value}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {sheet.extras_ready ? <TermDetailsPanel portal={portal} term={sheet.term} settings={sheet.settings} onSaved={saveSettings} /> : null}

      {released ? <Notice tone="info"><Lock className="mr-1 inline h-3.5 w-3.5" /> These results are released, so scores, comments, attendance and ratings are locked.{portal === "admin" ? " Withdraw the release to make changes." : " Ask the administrator to withdraw the release if something must change."}</Notice> : null}
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}

      {withResults.length === 0 ? (
        <EmptyPanel
          icon={<ClipboardPen className="h-6 w-6" />}
          title="No scores yet"
          message={`No scores have been entered for ${sheet.class_level.name} in ${termLabel(sheet.term)}. The broadsheet fills in as subject teachers enter scores.`}
          action={<Link href={scoresHref} className="inline-flex rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]">Open score entry</Link>}
        />
      ) : (
        <>
          <div role="tablist" className="inline-flex flex-wrap rounded-2xl bg-white p-1 shadow-sm">
            {([["broadsheet", "Broadsheet", Table2], ["comments", "Comments", MessageSquareText], ["records", "Attendance & ratings", ClipboardCheck]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${tab === value ? "bg-[#B22234] text-white" : "text-gray-600 hover:bg-gray-50"}`}>
                <Icon className="h-4 w-4" /> {label}{(value === "comments" && commentsDirty) || (value === "records" && recordsDirty) ? <span className="h-2 w-2 rounded-full bg-amber-400" aria-label="unsaved changes" /> : null}
              </button>
            ))}
          </div>
          {/* All stay mounted so unsaved entries survive switching tabs. */}
          <div hidden={tab !== "broadsheet"}><BroadsheetTable sheet={sheet} onPrint={(student) => print([student], `${student.full_name} ${termLabel(sheet.term)} report card`)} /></div>
          <div hidden={tab !== "comments"}>
            <CommentsEditor
              portal={portal}
              sheet={sheet}
              onSaved={(next) => { setSheet(next) }}
              onReleasedConflict={() => { void load() }}
              onDirtyChange={setCommentsDirty}
            />
          </div>
          <div hidden={tab !== "records"}>
            <RecordsEditor
              portal={portal}
              sheet={sheet}
              onSaved={(next) => { setSheet(next) }}
              onReleasedConflict={() => { void load() }}
              onDirtyChange={setRecordsDirty}
            />
          </div>
        </>
      )}

      {orderOpen ? (
        <SubjectOrderDialog
          sheet={sheet}
          termId={termId}
          classLevelId={classLevelId}
          onCancel={() => setOrderOpen(false)}
          onSaved={(subjects) => {
            // Only the order changes; unsaved comments, attendance and ratings are untouched.
            setSheet((current) => (current ? { ...current, subjects } : current))
            setOrderOpen(false)
            setNotice({ tone: "success", text: `Subject order saved for ${sheet.class_level.name}. The broadsheet, report sheets and students' reports now use it, for every term.` })
          }}
        />
      ) : null}
      {releaseOpen ? <ReleaseDialog sheet={sheet} check={releaseCheck(sheet)} busy={releasing} onCancel={() => setReleaseOpen(false)} onConfirm={() => void setRelease(true)} /> : null}
    </div>
  )
}
