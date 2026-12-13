"use client"

/**
 * Term details printed on every report card of the term (API migration 018): the number of
 * school days opened and the date the next term begins. Administrators edit them; class
 * teachers see them read-only. They apply to every class of the term.
 */

import { useState } from "react"
import { CalendarDays, LoaderCircle, Pencil, Save, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo } from "@/features/scores/ui"
import { formatTermDate } from "./reportCard"
import { RESULTS_NOT_READY } from "./messages"
import type { ReportSettings, ReportTerm } from "./types"

export function TermDetailsPanel({ portal, term, settings, onSaved }: {
  portal: "teacher" | "admin"
  term: ReportTerm
  settings: ReportSettings
  onSaved: (next: ReportSettings) => void
}) {
  const [editing, setEditing] = useState(false)
  const [days, setDays] = useState("")
  const [date, setDate] = useState("")
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)

  const open = () => {
    setDays(settings.school_days === null ? "" : String(settings.school_days))
    setDate(settings.next_term_begins ?? "")
    setNotice(null); setEditing(true)
  }

  const save = async () => {
    const trimmed = days.trim()
    if (trimmed !== "" && (!/^\d+$/.test(trimmed) || Number(trimmed) > 366)) { setNotice({ tone: "error", text: "School days opened must be a whole number from 0 to 366." }); return }
    const payload: Record<string, unknown> = { term_id: term.id }
    const nextDays = trimmed === "" ? null : Number(trimmed)
    if (nextDays !== settings.school_days) payload.school_days = nextDays
    if ((date || null) !== settings.next_term_begins) payload.next_term_begins = date || null
    if (Object.keys(payload).length === 1) { setEditing(false); return }
    setSaving(true); setNotice(null)
    try {
      const result = await bffClient.action<{ settings: ReportSettings }>("admin-term-results-settings", { payload })
      onSaved(result.settings)
      setEditing(false)
      setNotice({ tone: "success", text: `Term details saved for every class of ${term.name}.` })
    } catch (reason) {
      const info = errorInfo(reason, "The term details could not be saved.", RESULTS_NOT_READY)
      const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
      const label = (field?: string) => (field === "school_days" ? "School days opened" : field === "next_term_begins" ? "Next term begins" : "A value")
      setNotice({ tone: "error", text: [info.message, ...details.map((item) => `${label(item.field)} ${item.issue ?? "is invalid"}.`)].join(" ") })
    } finally { setSaving(false) }
  }

  const input = "rounded-xl border border-[#D9C6B2] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30"

  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-gray-900"><CalendarDays className="h-4 w-4 text-[#B22234]" /> Term details</h3>
          <p className="mt-0.5 text-xs text-gray-500">Printed on every report card of {term.name}{term.session_name ? `, ${term.session_name}` : ""} (all classes).</p>
        </div>
        {portal === "admin" && !editing ? (
          <button type="button" onClick={open} className="inline-flex items-center gap-1.5 self-start rounded-xl border-2 border-[#D9C6B2] px-3 py-1.5 text-sm font-medium text-gray-700 hover:border-gray-400"><Pencil className="h-3.5 w-3.5" /> Edit</button>
        ) : null}
      </div>

      {editing ? (
        <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <label className="block text-xs font-medium text-gray-700">School days opened
            <input inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value.replace(/[^\d]/g, "").slice(0, 3))} placeholder="e.g. 64" disabled={saving} className={`mt-1 block w-32 ${input}`} />
          </label>
          <label className="block text-xs font-medium text-gray-700">Next term begins
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={saving} className={`mt-1 block ${input}`} />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-4 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save"}
            </button>
            <button type="button" onClick={() => { setEditing(false); setNotice(null) }} disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#D9C6B2] px-3 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><X className="h-4 w-4" /> Cancel</button>
          </div>
        </form>
      ) : (
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-[#F9F5F1] px-4 py-3">
            <dt className="text-xs text-gray-500">School days opened</dt>
            <dd className="mt-0.5 font-heading text-base font-bold text-gray-900">{settings.school_days ?? <span className="text-sm font-medium text-amber-700">Not set</span>}</dd>
          </div>
          <div className="rounded-2xl bg-[#F9F5F1] px-4 py-3">
            <dt className="text-xs text-gray-500">Next term begins</dt>
            <dd className="mt-0.5 font-heading text-base font-bold text-gray-900">{formatTermDate(settings.next_term_begins) ?? <span className="text-sm font-medium text-amber-700">Not set</span>}</dd>
          </div>
        </dl>
      )}
      {notice ? <div className="mt-3"><Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice></div> : null}
    </section>
  )
}
