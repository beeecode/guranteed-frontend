"use client"

/** Confirmation before releasing a class's term results, listing anything still missing. */

import { useEffect } from "react"
import { AlertTriangle, CheckCircle2, Eye, LoaderCircle, X } from "lucide-react"
import { releaseWarnings, studentsWithResults, termLabel, type ReleaseCheck } from "./reportCard"
import type { Broadsheet } from "./types"

export function ReleaseDialog({ sheet, check, busy, onCancel, onConfirm }: { sheet: Broadsheet; check: ReleaseCheck; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const warnings = releaseWarnings(check)
  const count = studentsWithResults(sheet).length
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onCancel() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="release-title">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id="release-title" className="font-heading text-lg font-bold text-gray-900">Release {sheet.class_level.name} results?</h2>
          <button type="button" onClick={onCancel} disabled={busy} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </div>
        <p className="text-sm leading-6 text-gray-600">
          {count} student{count === 1 ? "" : "s"} will be able to see and print their {termLabel(sheet.term)} report card. While released, scores and comments of this class and term are locked; you can withdraw the release at any time.
        </p>
        {warnings.length ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="mb-2 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Not everything is complete</div>
            <ul className="list-disc space-y-1 pl-5">{warnings.map((warning) => <li key={warning}>{warning}.</li>)}</ul>
            <p className="mt-2 text-xs">You can still release; report cards show what has been entered so far.</p>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"><CheckCircle2 className="h-4 w-4" /> Every score and comment is filled in.</div>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">Cancel</button>
          <button type="button" onClick={onConfirm} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} {warnings.length ? "Release anyway" : "Release"}
          </button>
        </div>
      </div>
    </div>
  )
}
