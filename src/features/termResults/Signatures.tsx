"use client"

/**
 * Signatures and the school stamp on report sheets (migration 021, client decisions
 * 2026-12-19). Teachers draw signatures directly with a pointer or touch. The school stamp
 * remains a photo upload and is cleaned up in the browser. Printed on every copy.
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { ImageUp, LoaderCircle, PenLine, Save, Stamp, Trash2, X } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { ErrorPanel, LoadingPanel, Notice, errorInfo, type ErrorInfo } from "@/features/scores/ui"
import { prepareSignatureImage, type SignatureKind } from "./signatureImage"
import type { SignatureInfo } from "./types"

export const SIGNATURES_NOT_READY = "Signatures are not switched on yet: the database update (migration 021) has not been applied."
const NOT_READY_TITLE = "Signatures are not switched on yet"

type SignatureUploaderProps = {
  kind: SignatureKind
  /** e.g. "Mrs Bello's signature", "the school stamp" (used in messages). */
  name: string
  value: SignatureInfo
  onSave: (image: string | null) => Promise<SignatureInfo>
}

/** Signatures are drawn; the physical school stamp is still uploaded as a photo. */
export function SignatureUploader({ kind, name, value, onSave }: SignatureUploaderProps) {
  return kind === "signature"
    ? <DrawnSignature name={name} value={value} onSave={onSave} />
    : <StampUploader name={name} value={value} onSave={onSave} />
}

const DRAW_WIDTH = 900
const DRAW_HEIGHT = 300
const OUTPUT_WIDTH = 600
const OUTPUT_HEIGHT = 200

function signaturePng(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return null
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  let left = canvas.width
  let right = -1
  let top = canvas.height
  let bottom = -1
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (pixels.data[(y * canvas.width + x) * 4 + 3]! < 16) continue
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  if (right < left || bottom < top) return null

  const output = document.createElement("canvas")
  output.width = OUTPUT_WIDTH
  output.height = OUTPUT_HEIGHT
  const target = output.getContext("2d")
  if (!target) return null
  const sourceWidth = right - left + 1
  const sourceHeight = bottom - top + 1
  const paddingX = 28
  const paddingY = 24
  const scale = Math.min((OUTPUT_WIDTH - paddingX * 2) / sourceWidth, (OUTPUT_HEIGHT - paddingY * 2) / sourceHeight)
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  target.drawImage(canvas, left, top, sourceWidth, sourceHeight, (OUTPUT_WIDTH - width) / 2, (OUTPUT_HEIGHT - height) / 2, width, height)
  return output.toDataURL("image/png")
}

function SignaturePad({ name, disabled, onSubmit }: { name: string; disabled: boolean; onSubmit: (image: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const lastPoint = useRef<{ x: number; y: number } | null>(null)
  const [hasInk, setHasInk] = useState(false)

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    element.width = DRAW_WIDTH
    element.height = DRAW_HEIGHT
    const context = element.getContext("2d")
    if (!context) return
    context.strokeStyle = "#111827"
    context.lineWidth = 7
    context.lineCap = "round"
    context.lineJoin = "round"
  }, [])

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - bounds.left) * (DRAW_WIDTH / bounds.width), y: (event.clientY - bounds.top) * (DRAW_HEIGHT / bounds.height) }
  }
  const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = true
    lastPoint.current = point(event)
  }
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !lastPoint.current || disabled) return
    event.preventDefault()
    const next = point(event)
    const context = event.currentTarget.getContext("2d")
    if (!context) return
    context.beginPath()
    context.moveTo(lastPoint.current.x, lastPoint.current.y)
    context.lineTo(next.x, next.y)
    context.stroke()
    lastPoint.current = next
    setHasInk(true)
  }
  const stop = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    event.preventDefault()
    drawing.current = false
    lastPoint.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  const clear = () => {
    const element = canvas.current
    element?.getContext("2d")?.clearRect(0, 0, element.width, element.height)
    setHasInk(false)
  }
  const submit = () => {
    const image = canvas.current ? signaturePng(canvas.current) : null
    if (image) onSubmit(image)
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border-2 border-[#D9C6B2] bg-white shadow-inner focus-within:border-[#B22234] focus-within:ring-4 focus-within:ring-[#B22234]/10">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Drawing area for ${name}`}
          className="block aspect-[3/1] w-full cursor-crosshair touch-none select-none"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
        />
        <div className="pointer-events-none mx-6 -mt-3 border-b border-dotted border-gray-400" aria-hidden="true" />
        <p className="px-4 pb-3 pt-4 text-center text-xs text-gray-500">Draw inside the box with your finger, stylus, or mouse.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={submit} disabled={!hasInk || disabled} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#B22234] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-[#8B0000] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B22234]/25 disabled:cursor-not-allowed disabled:opacity-50">
          {disabled ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save signature
        </button>
        <button type="button" onClick={clear} disabled={!hasInk || disabled} className="min-h-11 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gray-200 disabled:opacity-50">Clear</button>
      </div>
    </div>
  )
}

function DrawnSignature({ name, value, onSave }: Omit<SignatureUploaderProps, "kind">) {
  const [current, setCurrent] = useState(value)
  const [editing, setEditing] = useState(!value.image)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)

  const save = async (image: string | null) => {
    if (image === null && !window.confirm(`Remove ${name}? Report sheets will print an empty signature line.`)) return
    setSaving(true); setNotice(null)
    try {
      const saved = await onSave(image)
      setCurrent(saved); setEditing(image === null)
      setNotice({ tone: "success", text: image ? `Saved. ${capitalise(name)} now prints clearly on report sheets.` : `Removed ${name}.` })
    } catch (reason) {
      setNotice({ tone: "error", text: errorInfo(reason, `${capitalise(name)} could not be saved.`, SIGNATURES_NOT_READY).message })
    } finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      {!editing && current.image ? (
        <>
          <div className="relative flex aspect-[3/1] items-center justify-center overflow-hidden rounded-2xl border border-[#e3d77a] bg-[#fdf6c3] px-6 py-3">
            <img src={current.image} alt={capitalise(name)} className="h-full w-full object-contain" />
            <span className="pointer-events-none absolute inset-x-6 bottom-3 border-b border-dotted border-gray-800" aria-hidden="true" />
          </div>
          <p className="text-xs leading-5 text-gray-500">This preview matches the signature that will appear on report sheets.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setEditing(true); setNotice(null) }} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gray-200 disabled:opacity-50"><PenLine className="h-4 w-4" /> Draw again</button>
            <button type="button" onClick={() => void save(null)} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:opacity-50">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Remove</button>
          </div>
        </>
      ) : (
        <>
          <SignaturePad name={name} disabled={saving} onSubmit={(image) => void save(image)} />
          {current.image ? <button type="button" onClick={() => { setEditing(false); setNotice(null) }} disabled={saving} className="rounded-xl px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50">Cancel and keep current signature</button> : null}
        </>
      )}
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
    </div>
  )
}

/** The physical school stamp is uploaded, cleaned and previewed. */
function StampUploader({ name, value, onSave }: Omit<SignatureUploaderProps, "kind">) {
  const [current, setCurrent] = useState(value)
  const [pending, setPending] = useState<string | null>(null)
  const [working, setWorking] = useState<"preparing" | "saving" | null>(null)
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const shown = pending ?? current.image
  const choose = async (file: File | undefined) => {
    if (!file) return
    setWorking("preparing"); setNotice(null)
    try {
      setPending(await prepareSignatureImage(file, "stamp"))
    } catch (reason) {
      setNotice({ tone: "error", text: reason instanceof Error ? reason.message : "This picture could not be used." })
    } finally {
      setWorking(null)
      if (fileInput.current) fileInput.current.value = ""
    }
  }
  const save = async (image: string | null) => {
    if (image === null && !window.confirm(`Remove ${name}? Report sheets will print an empty stamp box.`)) return
    setWorking("saving"); setNotice(null)
    try {
      const saved = await onSave(image)
      setCurrent(saved); setPending(null)
      setNotice({ tone: "success", text: image ? `Saved. ${capitalise(name)} now prints on report sheets.` : `Removed ${name}.` })
    } catch (reason) {
      setNotice({ tone: "error", text: errorInfo(reason, `${capitalise(name)} could not be saved.`, SIGNATURES_NOT_READY).message })
    } finally { setWorking(null) }
  }

  return (
    <div className="space-y-3">
      <div className="relative flex h-40 items-end justify-center overflow-hidden rounded-2xl border border-[#e3d77a] bg-[#fdf6c3] px-4 pb-2 pt-3">
        {shown ? (
          <img src={shown} alt={pending ? `Preview of ${name}` : capitalise(name)} className="max-h-full max-w-[60%] self-center object-contain" />
        ) : (
          <span className="self-center text-sm text-gray-500">No stamp uploaded</span>
        )}
        {working === "preparing" ? <span className="absolute inset-0 flex items-center justify-center gap-2 bg-white/70 text-sm text-gray-700"><LoaderCircle className="h-4 w-4 animate-spin" /> Preparing the picture…</span> : null}
      </div>
      {pending ? <p className="text-xs text-gray-600">Preview: this is how it will print. Save it, or choose another picture.</p> : null}

      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void choose(event.target.files?.[0])} />
      <div className="flex flex-wrap gap-2">
        {pending ? (
          <>
            <button type="button" onClick={() => void save(pending)} disabled={working !== null} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-4 py-2 text-sm font-medium text-white shadow-md hover:bg-[#8B0000] disabled:opacity-60">
              {working === "saving" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </button>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={working !== null} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50"><ImageUp className="h-4 w-4" /> Choose another</button>
            <button type="button" onClick={() => { setPending(null); setNotice(null) }} disabled={working !== null} className="rounded-xl px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50">Cancel</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={working !== null} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400 disabled:opacity-50">
              <ImageUp className="h-4 w-4" /> {current.image ? "Change" : "Upload photo"}
            </button>
            {current.image ? (
              <button type="button" onClick={() => void save(null)} disabled={working !== null} className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                {working === "saving" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Remove
              </button>
            ) : null}
          </>
        )}
      </div>
      <p className="text-xs leading-5 text-gray-500">Stamp it on plain white paper and take a clear, straight photo. The white paper is removed automatically.</p>
      {notice ? <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice> : null}
    </div>
  )
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A modal that loads one signature and lets it be changed (Teachers page, teacher portal). */
export function SignatureModal({ title, description, name, load, save, onClose }: {
  title: string
  description: string
  name: string
  load: () => Promise<SignatureInfo>
  save: (image: string | null) => Promise<SignatureInfo>
  onClose: () => void
}) {
  const [value, setValue] = useState<SignatureInfo | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const fetchValue = useCallback(async () => {
    setError(null)
    try { setValue(await load()) } catch (reason) { setError(errorInfo(reason, "The signature could not be loaded.", SIGNATURES_NOT_READY)) }
  }, [load])
  useEffect(() => {
    const timer = window.setTimeout(() => { void fetchValue() }, 0)
    return () => window.clearTimeout(timer)
  }, [fetchValue])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="signature-title">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-2 flex items-start justify-between gap-4">
          <h2 id="signature-title" className="flex items-center gap-2 font-heading text-lg font-bold text-gray-900"><PenLine className="h-5 w-5 text-[#B22234]" /> {title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-4 text-sm leading-6 text-gray-600">{description}</p>
        {error ? <ErrorPanel error={error} onRetry={() => void fetchValue()} notReadyTitle={NOT_READY_TITLE} /> : !value ? <LoadingPanel label="Loading signature…" /> : <SignatureUploader kind="signature" name={name} value={value} onSave={save} />}
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onClose} className="rounded-xl border-2 border-[#D9C6B2] px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400">Done</button>
        </div>
      </div>
    </div>
  )
}

type SchoolSignatures = { head_teacher: SignatureInfo; school_stamp: SignatureInfo }
const saveSchool = (kind: "head_teacher" | "school_stamp") => async (image: string | null) =>
  (await bffClient.action<{ signature: SignatureInfo }>("admin-report-signature-save", { params: { kind }, payload: { image } })).signature

/** Academic Settings: the head teacher's signature and the school stamp (administrators). */
export function ReportSignaturesPanel() {
  const [value, setValue] = useState<SchoolSignatures | null>(null)
  const [error, setError] = useState<ErrorInfo | null>(null)
  const load = useCallback(async () => {
    setError(null)
    try { setValue(await bffClient.action<SchoolSignatures>("admin-report-signatures")) } catch (reason) { setError(errorInfo(reason, "The signatures could not be loaded.", SIGNATURES_NOT_READY)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <section>
      <h2 className="mb-1 font-heading text-lg font-bold text-gray-900">Report sheet signatures</h2>
      <p className="mb-4 text-sm text-gray-500">Printed on every report sheet, including the copy students print at home. Teachers draw their signature directly in the portal with a finger, stylus, or mouse.</p>
      {error ? <ErrorPanel error={error} onRetry={() => void load()} notReadyTitle={NOT_READY_TITLE} /> : !value ? <LoadingPanel label="Loading signatures…" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-gray-900"><PenLine className="h-4 w-4 text-[#B22234]" /> Head teacher&apos;s signature</h3>
            <SignatureUploader kind="signature" name="the head teacher's signature" value={value.head_teacher} onSave={saveSchool("head_teacher")} />
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-bold text-gray-900"><Stamp className="h-4 w-4 text-[#B22234]" /> School stamp</h3>
            <SignatureUploader kind="stamp" name="the school stamp" value={value.school_stamp} onSave={saveSchool("school_stamp")} />
          </div>
        </div>
      )}
    </section>
  )
}
