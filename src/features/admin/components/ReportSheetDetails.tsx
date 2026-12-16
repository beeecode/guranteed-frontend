"use client"

/**
 * Report sheet details of one student (API migration 019, client decision 2026-12-16):
 * the admission number printed on the report sheet and the passport photo. Administrators
 * only. The admission number never changes the student ID used to sign in to the CBT.
 * Photos are cropped to passport shape (4:5) and shrunk to a small JPEG in the browser
 * before upload (the API accepts JPEGs of at most 150 KB).
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, IdCard, LoaderCircle, Save, Trash2 } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { Notice, errorInfo } from "@/features/scores/ui"
import { preparePassportPhoto } from "./passportPhoto"

interface Profile { admission_no: string | null; photo: string | null; photo_updated_at: string | null }

const NOT_READY = "Admission numbers and passport photos are not switched on yet: the database update (migration 019) has not been applied."

export function ReportSheetDetails({ studentId, studentName }: { studentId: string; studentName: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadError, setLoadError] = useState<{ message: string; notReady: boolean } | null>(null)
  const [admission, setAdmission] = useState("")
  const [busy, setBusy] = useState<"number" | "photo" | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try {
      const result = await bffClient.action<{ profile: Profile }>("admin-student-report-profile", { params: { studentId } })
      setProfile(result.profile)
      setAdmission(result.profile.admission_no ?? "")
      setLoadError(null)
    } catch (reason) {
      const info = errorInfo(reason, "The report sheet details could not be loaded.", NOT_READY)
      setLoadError({ message: info.message, notReady: info.code === "FEATURE_NOT_READY" })
    }
  }, [studentId])
  useEffect(() => { const timer = window.setTimeout(() => { void load() }, 0); return () => window.clearTimeout(timer) }, [load])

  const save = async (payload: { admission_no?: string | null; photo?: string | null }, kind: "number" | "photo", success: string) => {
    setBusy(kind); setNotice(null)
    try {
      const result = await bffClient.action<{ profile: Profile }>("admin-student-report-profile-save", { params: { studentId }, payload })
      setProfile(result.profile)
      setAdmission(result.profile.admission_no ?? "")
      setNotice({ tone: "success", text: success })
    } catch (reason) {
      const info = errorInfo(reason, "The change could not be saved.", NOT_READY)
      const details = Array.isArray(info.details) ? (info.details as Array<{ issue?: string }>).map((item) => item.issue).filter(Boolean) : []
      setNotice({ tone: "error", text: details.length ? `${info.message} ${details.join("; ")}.` : info.message })
    } finally { setBusy(null) }
  }

  const choosePhoto = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ""
    if (!file) return
    setNotice(null)
    let photo: string
    try { photo = await preparePassportPhoto(file) } catch (reason) {
      setNotice({ tone: "error", text: reason instanceof Error ? reason.message : "This picture could not be used." })
      return
    }
    await save({ photo }, "photo", "Passport photo saved. It prints on the report sheet.")
  }

  const tidy = admission.trim().replace(/\s+/g, " ")
  const changed = profile !== null && tidy !== (profile.admission_no ?? "")

  return (
    <section className="rounded-2xl border border-[#E8D9CB] p-5">
      <h3 className="font-heading font-700 text-gray-900 mb-1">Report sheet details</h3>
      <p className="text-xs text-gray-500 mb-4">Printed on {studentName}&apos;s term report sheet. The student ID used to sign in to the CBT does not change.</p>
      {loadError ? (
        <Notice tone={loadError.notReady ? "info" : "error"}>{loadError.message}{loadError.notReady ? null : <button type="button" onClick={() => { setLoadError(null); void load() }} className="ml-2 font-semibold underline">Try again</button>}</Notice>
      ) : !profile ? (
        <div className="py-6 text-center"><LoaderCircle className="mx-auto w-5 h-5 animate-spin text-[#B22234]" /></div>
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-[125px] w-[100px] items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-[#D9C6B2] bg-gray-50">
              {profile.photo ? (
                <img src={profile.photo} alt={`Passport photo of ${studentName}`} className="h-full w-full object-cover" />
              ) : <span className="px-2 text-center text-[11px] text-gray-400">No passport photo</span>}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void choosePhoto(event.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9C6B2] px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {busy === "photo" ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />} {profile.photo ? "Change photo" : "Upload photo"}
            </button>
            {profile.photo ? (
              <button type="button" onClick={() => { if (window.confirm(`Remove ${studentName}'s passport photo?`)) void save({ photo: null }, "photo", "Passport photo removed.") }} disabled={busy !== null} className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /> Remove</button>
            ) : null}
          </div>
          <form className="flex-1" onSubmit={(event) => { event.preventDefault(); if (changed) void save({ admission_no: tidy || null }, "number", tidy ? `Admission number saved: ${tidy}.` : "Admission number cleared.") }}>
            <label htmlFor="admission-no" className="flex items-center gap-1.5 text-xs text-gray-500 mb-1"><IdCard className="w-3.5 h-3.5" /> Admission number</label>
            <input id="admission-no" value={admission} onChange={(event) => setAdmission(event.target.value.slice(0, 40))} placeholder="e.g. GFMS/2025/0142" disabled={busy !== null} className="w-full px-4 py-2.5 rounded-xl border border-[#D9C6B2] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" />
            <p className="mt-1 text-xs text-gray-400">Letters, digits, spaces and / . _ - only. Each student&apos;s number must be different.</p>
            <button type="submit" disabled={!changed || busy !== null} className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B22234] text-white text-sm font-medium disabled:opacity-50">
              {busy === "number" ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save admission number
            </button>
            <p className="mt-3 text-xs text-gray-400">Photo: a clear head-and-shoulders picture. It is cropped to passport shape and made smaller before upload.</p>
          </form>
        </div>
      )}
      {notice ? <div className="mt-4"><Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice></div> : null}
    </section>
  )
}
