"use client"

/** Teachers replace the temporary password the administrator gave them. */

import { useState } from "react"
import { Eye, EyeOff, LoaderCircle } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo } from "@/features/scores/ui"

const MIN_LENGTH = 6
const ISSUES: Record<string, string> = {
  required: "is required",
  too_short: `must be at least ${MIN_LENGTH} characters`,
  too_long: "is too long",
  leading_or_trailing_whitespace: "must not start or end with a space",
  same_as_current: "must be different from the current password",
}
const FIELDS: Record<string, string> = { current_password: "Current password", new_password: "New password" }

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!current || !next) { setError("Enter your current password and a new password."); return }
    if (next.length < MIN_LENGTH) { setError(`The new password must be at least ${MIN_LENGTH} characters.`); return }
    if (next !== next.trim()) { setError("The new password must not start or end with a space."); return }
    if (next !== confirm) { setError("The two new passwords do not match."); return }
    if (next === current) { setError("Choose a password different from the current one."); return }
    setSaving(true)
    setError("")
    try {
      await bffClient.action("staff-change-password", { payload: { current_password: current, new_password: next } })
      setDone(true)
    } catch (reason) {
      const info = errorInfo(reason, "The password could not be changed.")
      const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
      setError(details.length ? details.map((item) => `${FIELDS[item.field ?? ""] ?? "A field"} ${ISSUES[item.issue ?? ""] ?? item.issue ?? "is invalid"}.`).join(" ") : info.message)
    } finally { setSaving(false) }
  }

  const input = "w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#1F3A2E]/30"
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
        <h2 id="change-password-title" className="font-heading text-xl font-bold text-gray-900">Change password</h2>
        {done ? (
          <div className="mt-5 space-y-5">
            <Notice tone="success">Your password has been changed. Use the new password next time you sign in.</Notice>
            <button type="button" onClick={onClose} className="w-full rounded-xl bg-[#1F3A2E] py-3 text-sm font-semibold text-white">Close</button>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-gray-500">If the administrator gave you a temporary password, replace it with one only you know.</p>
            <div className="mt-5 space-y-4">
              {[["Current password", current, setCurrent, "current-password"], ["New password", next, setNext, "new-password"], ["Repeat new password", confirm, setConfirm, "new-password"]].map(([label, value, setter, autoComplete]) => (
                <label key={label as string} className="block">
                  <span className="mb-1.5 block text-xs font-medium text-gray-700">{label as string}</span>
                  <div className="relative">
                    <input type={show ? "text" : "password"} value={value as string} autoComplete={autoComplete as string} onChange={(event) => (setter as (text: string) => void)(event.target.value)} className={input} />
                  </div>
                </label>
              ))}
              <button type="button" onClick={() => setShow(!show)} className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? "Hide passwords" : "Show passwords"}
              </button>
              {error ? <Notice tone="error">{error}</Notice> : null}
            </div>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border-2 border-[#D9C6B2] py-3 text-sm font-medium text-gray-700 hover:border-gray-400">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1F3A2E] py-3 text-sm font-semibold text-white hover:bg-[#16291f] disabled:opacity-60">
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {saving ? "Saving…" : "Change password"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
