"use client"

/**
 * Teacher accounts (API migration 016). The administrator creates a teacher login, gives
 * them the temporary password (shown once, never stored readable), and assigns the class
 * and subject pairs they may score. Deactivated teachers cannot sign in.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import { BookOpen, Check, Copy, KeyRound, LoaderCircle, Pencil, PenLine, Plus, Power, UserCog, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { EmptyPanel, ErrorPanel, LoadingPanel, Notice, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { SignatureModal } from "@/features/termResults/Signatures"
import type { SignatureInfo } from "@/features/termResults/types"

interface Assignment { id?: number; class_level_id: number; subject_id: number; class_level: { id: number; code: string; name: string } | null; subject: { id: number; name: string } | null }
interface Teacher { id: string; full_name: string; email: string; is_active: boolean; created_at: string | null; assignments: Assignment[] }
interface Credentials { email: string; temp_password: string }
interface Level { id: number; code: string; name: string; is_active: boolean; sort_order: number }
interface Subject { id: number; name: string }

const detailText = (info: ErrorInfo) => {
  const details = Array.isArray(info.details) ? (info.details as Array<{ field?: string; issue?: string }>) : []
  return details.length ? `${info.message} ${details.map((item) => `${item.field === "full_name" ? "Name" : item.field === "email" ? "Email" : item.field}: ${item.issue}.`).join(" ")}` : info.message
}

export function TeachersManager() {
  const [teachers, setTeachers] = useState<Teacher[] | null>(null)
  const [loadError, setLoadError] = useState<ErrorInfo | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<Teacher | "new" | null>(null)
  const [assigning, setAssigning] = useState<Teacher | null>(null)
  const [signing, setSigning] = useState<Teacher | null>(null)
  const [credentials, setCredentials] = useState<{ name: string; value: Credentials; created: boolean } | null>(null)

  const load = useCallback(async () => {
    try {
      const result = await bffClient.action<{ teachers: Teacher[] }>("admin-teachers-list")
      setTeachers(result.teachers ?? [])
      setLoadError(null)
    } catch (reason) { setLoadError(errorInfo(reason, "Teachers could not be loaded.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const toggleActive = async (teacher: Teacher) => {
    if (teacher.is_active && !window.confirm(`Deactivate ${teacher.full_name}? They will no longer be able to sign in. Their scores are kept.`)) return
    setBusy(teacher.id); setNotice(null)
    try {
      await bffClient.action("admin-teacher-update", { params: { teacherId: teacher.id }, payload: { is_active: !teacher.is_active } })
      setNotice({ tone: "success", text: `${teacher.full_name} ${teacher.is_active ? "deactivated" : "activated"}.` })
      await load()
    } catch (reason) { setNotice({ tone: "error", text: errorInfo(reason, "The teacher could not be updated.").message }) }
    finally { setBusy(null) }
  }

  const resetPassword = async (teacher: Teacher) => {
    if (!window.confirm(`Give ${teacher.full_name} a new temporary password? Their current password stops working immediately.`)) return
    setBusy(teacher.id); setNotice(null)
    try {
      const result = await bffClient.action<{ credentials: Credentials }>("admin-teacher-reset-password", { params: { teacherId: teacher.id } })
      setCredentials({ name: teacher.full_name, value: result.credentials, created: false })
    } catch (reason) { setNotice({ tone: "error", text: errorInfo(reason, "The password could not be reset.").message }) }
    finally { setBusy(null) }
  }

  if (loadError && !teachers) return <ErrorPanel error={loadError} onRetry={() => void load()} />
  if (!teachers) return <LoadingPanel label="Loading teachers…" />

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <p className="max-w-xl text-sm text-gray-500">Teachers sign in at <span className="font-medium text-gray-700">/teacher/login</span> with their email. They can only enter scores for the classes and subjects you assign to them.</p>
        <button type="button" onClick={() => setEditing("new")} className="flex items-center justify-center gap-2 rounded-xl bg-[#B22234] px-5 py-3 text-sm font-medium text-white shadow-md transition-colors hover:bg-[#8B0000]">
          <Plus className="h-4 w-4" /> Add Teacher
        </button>
      </div>

      <div className="mb-4 space-y-3">
        {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
        {loadError ? <Notice tone="error">{loadError.message}</Notice> : null}
      </div>

      {teachers.length === 0 ? (
        <EmptyPanel icon={<UserCog className="h-6 w-6" />} title="No teachers yet" message="Add a teacher to give them a login, then assign the classes and subjects they teach." />
      ) : (
        <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
          <div className="divide-y divide-gray-50">
            {teachers.map((teacher) => (
              <div key={teacher.id} className={`flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center ${teacher.is_active ? "" : "opacity-60"}`}>
                <div className="min-w-0 lg:w-64">
                  <div className="truncate text-sm font-medium text-gray-900">{teacher.full_name}</div>
                  <div className="truncate text-xs text-gray-400">{teacher.email}</div>
                </div>
                <div className="flex flex-1 flex-wrap gap-1.5">
                  {teacher.assignments.length === 0 ? <span className="text-xs text-gray-400">No classes assigned</span> : teacher.assignments.map((item) => (
                    <span key={`${item.class_level_id}:${item.subject_id}`} className="rounded-full bg-[#F9F5F1] px-2.5 py-1 text-xs text-gray-700">{item.class_level?.code ?? item.class_level_id} · {item.subject?.name ?? item.subject_id}</span>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <span className={`mr-2 rounded-full px-2.5 py-1 text-xs font-medium ${teacher.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{teacher.is_active ? "Active" : "Inactive"}</span>
                  <button type="button" onClick={() => setAssigning(teacher)} title="Classes and subjects" className="rounded-lg p-2 text-gray-400 hover:bg-green-50 hover:text-green-700"><BookOpen className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setSigning(teacher)} title="Signature" aria-label={`Signature of ${teacher.full_name}`} className="rounded-lg p-2 text-gray-400 hover:bg-purple-50 hover:text-purple-700"><PenLine className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setEditing(teacher)} title="Rename" className="rounded-lg p-2 text-gray-400 hover:bg-blue-50 hover:text-blue-600"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => void resetPassword(teacher)} disabled={busy !== null} title="Reset password" className="rounded-lg p-2 text-gray-400 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50"><KeyRound className="h-4 w-4" /></button>
                  <button type="button" onClick={() => void toggleActive(teacher)} disabled={busy !== null} title={teacher.is_active ? "Deactivate" : "Activate"} className="rounded-lg p-2 text-gray-400 hover:bg-orange-50 hover:text-orange-600 disabled:opacity-50">
                    {busy === teacher.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editing ? (
        <TeacherModal
          teacher={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message, created) => {
            setEditing(null)
            if (created) setCredentials(created)
            else setNotice({ tone: "success", text: message })
            void load()
          }}
        />
      ) : null}
      {assigning ? <AssignmentsModal teacher={assigning} onClose={() => setAssigning(null)} onSaved={(message) => { setAssigning(null); setNotice({ tone: "success", text: message }); void load() }} /> : null}
      {credentials ? <CredentialsModal {...credentials} onClose={() => setCredentials(null)} /> : null}
      {signing ? <TeacherSignatureModal teacher={signing} onClose={() => setSigning(null)} /> : null}
    </>
  )
}

function TeacherModal({ teacher, onClose, onSaved }: { teacher: Teacher | null; onClose: () => void; onSaved: (message: string, created?: { name: string; value: Credentials; created: boolean }) => void }) {
  const [name, setName] = useState(teacher?.full_name ?? "")
  const [email, setEmail] = useState(teacher?.email ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const save = async () => {
    if (name.trim().length < 2) { setError("Enter the teacher's full name."); return }
    if (!teacher && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid email address (the teacher signs in with it)."); return }
    setSaving(true); setError("")
    try {
      if (teacher) {
        await bffClient.action("admin-teacher-update", { params: { teacherId: teacher.id }, payload: { full_name: name.trim() } })
        onSaved(`${name.trim()} updated.`)
      } else {
        const result = await bffClient.action<{ teacher: Teacher; credentials: Credentials }>("admin-teacher-create", { payload: { full_name: name.trim(), email: email.trim().toLowerCase() } })
        onSaved(`${name.trim()} created.`, { name: result.teacher.full_name, value: result.credentials, created: true })
      }
    } catch (reason) { setError(detailText(errorInfo(reason, "The teacher could not be saved."))) }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-3xl bg-white p-7 shadow-2xl">
        <h2 className="mb-6 font-heading text-xl font-bold text-gray-900">{teacher ? "Edit Teacher" : "Add Teacher"}</h2>
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-gray-700">Full name *</span>
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} className="w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30" placeholder="e.g. Grace Adeyemi" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-gray-700">Email (used to sign in) {teacher ? "(cannot be changed)" : "*"}</span>
            <input type="email" value={email} disabled={Boolean(teacher)} onChange={(event) => setEmail(event.target.value)} maxLength={150} className="w-full rounded-xl border border-[#D9C6B2] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B22234]/30 disabled:bg-gray-50 disabled:text-gray-500" placeholder="teacher@example.com" />
          </label>
          {!teacher ? <p className="text-xs text-gray-500">A temporary password is created and shown once on the next screen. Give it to the teacher; they can change it after signing in.</p> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border-2 border-[#D9C6B2] py-3 text-sm font-medium text-gray-700 hover:border-gray-400">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#B22234] py-3 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {teacher ? "Save Changes" : "Create Teacher"}
          </button>
        </div>
      </div>
    </div>
  )
}

// Migration 021: the teacher's signature on the report sheets of the class they are class teacher of.
function TeacherSignatureModal({ teacher, onClose }: { teacher: Teacher; onClose: () => void }) {
  const load = useCallback(async () => (await bffClient.action<{ signature: SignatureInfo }>("admin-teacher-signature", { params: { teacherId: teacher.id } })).signature, [teacher.id])
  const save = useCallback(async (image: string | null) => (await bffClient.action<{ signature: SignatureInfo }>("admin-teacher-signature-save", { params: { teacherId: teacher.id }, payload: { image } })).signature, [teacher.id])
  return (
    <SignatureModal
      title={`${teacher.full_name}'s signature`}
      description="Printed on the report sheets of the class this teacher is class teacher of. Draw it below with a finger, stylus, or mouse. Teachers can also draw their own from the teacher portal."
      name={`${teacher.full_name}'s signature`}
      load={load}
      save={save}
      onClose={onClose}
    />
  )
}

function CredentialsModal({ name, value, created, onClose }: { name: string; value: Credentials; created: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `Teacher portal sign-in\nEmail: ${value.email}\nTemporary password: ${value.temp_password}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setCopied(false) }
  }
  const close = () => {
    if (!copied && !window.confirm("This password will not be shown again. Have you written it down or copied it?")) return
    onClose()
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
        <h2 className="font-heading text-xl font-bold text-gray-900">{created ? "Teacher created" : "Password reset"}</h2>
        <p className="mt-1 text-sm text-gray-500">Give these sign-in details to {name}. The password is shown <strong>only once</strong>.</p>
        <dl className="mt-5 space-y-3 rounded-2xl bg-[#F9F5F1] p-4 text-sm">
          <div><dt className="text-xs text-gray-500">Email</dt><dd className="font-medium text-gray-900">{value.email}</dd></div>
          <div><dt className="text-xs text-gray-500">Temporary password</dt><dd className="select-all font-mono text-lg font-semibold tracking-wider text-gray-900">{value.temp_password}</dd></div>
        </dl>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => void copy()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-[#D9C6B2] py-3 text-sm font-medium text-gray-700 hover:border-gray-400">
            {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy details"}
          </button>
          <button type="button" onClick={close} className="flex-1 rounded-xl bg-[#B22234] py-3 text-sm font-medium text-white hover:bg-[#8B0000]">Done</button>
        </div>
      </div>
    </div>
  )
}

function AssignmentsModal({ teacher, onClose, onSaved }: { teacher: Teacher; onClose: () => void; onSaved: (message: string) => void }) {
  const [levels, setLevels] = useState<Level[] | null>(null)
  const [subjects, setSubjects] = useState<Subject[] | null>(null)
  const [loadError, setLoadError] = useState<ErrorInfo | null>(null)
  const [pairs, setPairs] = useState<Set<string>>(() => new Set(teacher.assignments.map((item) => `${item.class_level_id}:${item.subject_id}`)))
  const [levelId, setLevelId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const [levelResult, subjectResult] = await Promise.all([
        bffClient.action<{ levels?: Level[] }>("admin-class-levels"),
        bffClient.action<{ subjects?: Subject[] }>("admin-subjects-list"),
      ])
      const active = [...(levelResult.levels ?? [])].filter((level) => level.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      setLevels(active)
      setSubjects([...(subjectResult.subjects ?? [])].sort((a, b) => a.name.localeCompare(b.name)))
      setLevelId((current) => current ?? active[0]?.id ?? null)
    } catch (reason) { setLoadError(errorInfo(reason, "Classes and subjects could not be loaded.")) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  // Saved pairs may name a class that has since been deactivated: fall back to the saved names.
  const levelName = useMemo(() => new Map<number, string>([...teacher.assignments.map((item): [number, string] => [item.class_level_id, item.class_level?.name ?? `Class ${item.class_level_id}`]), ...(levels ?? []).map((level): [number, string] => [level.id, level.name])]), [levels, teacher.assignments])
  const subjectName = useMemo(() => new Map<number, string>([...teacher.assignments.map((item): [number, string] => [item.subject_id, item.subject?.name ?? `Subject ${item.subject_id}`]), ...(subjects ?? []).map((subject): [number, string] => [subject.id, subject.name])]), [subjects, teacher.assignments])
  const toggle = (key: string) => setPairs((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next })
  const countFor = (id: number) => [...pairs].filter((key) => key.startsWith(`${id}:`)).length

  const save = async () => {
    if (pairs.size > 60) { setError("Assign at most 60 class and subject pairs."); return }
    setSaving(true); setError("")
    try {
      const assignments = [...pairs].map((key) => { const [level, subject] = key.split(":"); return { class_level_id: Number(level), subject_id: Number(subject) } })
      await bffClient.action("admin-teacher-assignments", { params: { teacherId: teacher.id }, payload: { assignments } })
      onSaved(`${teacher.full_name}: ${assignments.length} class and subject pair${assignments.length === 1 ? "" : "s"} saved.`)
    } catch (reason) { setError(errorInfo(reason, "The assignments could not be saved.").message) }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl bg-white shadow-2xl">
        <div className="border-b border-gray-100 px-7 py-5">
          <h2 className="font-heading text-xl font-bold text-gray-900">Classes and subjects</h2>
          <p className="mt-1 text-sm text-gray-500">Choose what {teacher.full_name} teaches. They can only open these score sheets.</p>
        </div>
        <div className="flex-1 overflow-y-auto px-7 py-5">
          {loadError ? <Notice tone="error">{loadError.message} <button type="button" onClick={() => void load()} className="ml-1 font-semibold underline">Try again</button></Notice> : null}
          {!levels || !subjects ? (!loadError ? <div className="py-8 text-center text-sm text-gray-500"><LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin text-[#B22234]" /> Loading classes and subjects…</div> : null) : levels.length === 0 || subjects.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">{levels.length === 0 ? "There are no active classes yet. Add classes first." : "There are no subjects yet. Add subjects first."}</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-[180px_1fr]">
              <div className="space-y-1">
                {levels.map((level) => (
                  <button key={level.id} type="button" onClick={() => setLevelId(level.id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${levelId === level.id ? "bg-[#B22234] text-white" : "text-gray-700 hover:bg-[#F9F5F1]"}`}>
                    <span className="truncate">{level.name}</span>
                    {countFor(level.id) ? <span className={`ml-2 rounded-full px-2 text-xs ${levelId === level.id ? "bg-white/20" : "bg-[#F9F5F1] text-gray-600"}`}>{countFor(level.id)}</span> : null}
                  </button>
                ))}
              </div>
              <div>
                {levelId ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {subjects.map((subject) => {
                      const key = `${levelId}:${subject.id}`
                      return (
                        <label key={key} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${pairs.has(key) ? "border-[#B22234] bg-[#B22234]/5 text-[#8B0000]" : "border-[#E8D9CB] text-gray-700"}`}>
                          <input type="checkbox" checked={pairs.has(key)} onChange={() => toggle(key)} className="h-4 w-4 accent-[#B22234]" /> {subject.name}
                        </label>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          )}
          {pairs.size ? (
            <div className="mt-5 border-t border-gray-100 pt-4">
              <div className="mb-2 text-xs font-medium text-gray-500">Selected ({pairs.size})</div>
              <div className="flex flex-wrap gap-1.5">
                {[...pairs].map((key) => {
                  const [level, subject] = key.split(":").map(Number)
                  return (
                    <span key={key} className="inline-flex items-center gap-1 rounded-full bg-[#F9F5F1] py-1 pl-2.5 pr-1 text-xs text-gray-700">
                      {levelName.get(level ?? 0) ?? `Class ${level}`} · {subjectName.get(subject ?? 0) ?? `Subject ${subject}`}
                      <button type="button" aria-label="Remove" onClick={() => toggle(key)} className="rounded-full p-0.5 hover:bg-gray-200"><X className="h-3 w-3" /></button>
                    </span>
                  )
                })}
              </div>
            </div>
          ) : null}
          {error ? <div className="mt-4"><Notice tone="error">{error}</Notice></div> : null}
        </div>
        <div className="flex gap-3 border-t border-gray-100 px-7 py-5">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border-2 border-[#D9C6B2] py-3 text-sm font-medium text-gray-700 hover:border-gray-400">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving || !levels || !subjects} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#B22234] py-3 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} Save
          </button>
        </div>
      </div>
    </div>
  )
}
