"use client"

/** Shared states for the score-entry screens (teacher and admin): loading, empty, error. */

import { useEffect, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Info, LoaderCircle, RefreshCw } from "lucide-react"
import { ApiError } from "@/lib/api/core"

export interface ErrorInfo { message: string; code: string | null; status: number | null; details?: unknown }

const NOT_READY_MESSAGE = "Score entry is being set up: the school database update for this feature has not been applied yet. Please tell the administrator."

/** `notReadyMessage` replaces the API text when the feature's database update is missing. */
export function errorInfo(reason: unknown, fallback: string, notReadyMessage = NOT_READY_MESSAGE): ErrorInfo {
  if (reason instanceof ApiError) {
    const code = reason.code ?? null
    return { message: code === "FEATURE_NOT_READY" ? notReadyMessage : reason.message || fallback, code, status: reason.status, details: reason.details }
  }
  return { message: reason instanceof Error && reason.message ? reason.message : fallback, code: null, status: null }
}

export function Notice({ tone, children, onDismiss }: { tone: "error" | "success" | "info" | "warning"; children: ReactNode; onDismiss?: () => void }) {
  const styles = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-green-200 bg-green-50 text-green-800",
    info: "border-blue-200 bg-blue-50 text-blue-800",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
  }[tone]
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {onDismiss ? <button type="button" onClick={onDismiss} className="text-xs font-semibold opacity-70 hover:opacity-100">Dismiss</button> : null}
    </div>
  )
}

export function LoadingPanel({ label }: { label: string }) {
  return (
    <div className="rounded-3xl bg-white p-12 text-center text-sm text-gray-500 shadow-sm" aria-busy="true">
      <LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin text-[#B22234]" /> {label}
    </div>
  )
}

/** Skeleton rows while a score sheet loads. */
export function SheetSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm" aria-busy="true" aria-label="Loading score sheet">
      <div className="h-12 animate-pulse border-b border-gray-100 bg-gray-50" />
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-gray-50 px-5 py-3">
          <div className="h-4 w-6 animate-pulse rounded bg-gray-100" />
          <div className="h-4 flex-1 animate-pulse rounded bg-gray-100" />
          {Array.from({ length: 4 }, (__, cell) => <div key={cell} className="h-8 w-16 animate-pulse rounded-lg bg-gray-100" />)}
        </div>
      ))}
    </div>
  )
}

export function EmptyPanel({ icon, title, message, action }: { icon: ReactNode; title: string; message: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl bg-white px-6 py-12 text-center shadow-sm">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0F0] text-[#B22234]">{icon}</div>
      <h2 className="font-heading text-lg font-bold text-gray-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">{message}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function ErrorPanel({ error, onRetry, notReadyTitle = "Score entry is not switched on yet" }: { error: ErrorInfo; onRetry?: () => void; notReadyTitle?: string }) {
  const notReady = error.code === "FEATURE_NOT_READY"
  return (
    <EmptyPanel
      icon={<AlertTriangle className="h-6 w-6" />}
      title={notReady ? notReadyTitle : "This could not be loaded"}
      message={error.message}
      action={onRetry ? (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-xl bg-[#B22234] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8B0000]">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      ) : undefined}
    />
  )
}

/**
 * Warns before leaving with unsaved scores: closing or reloading the tab, and clicking any
 * link on the page (the sidebar included).
 */
export function useUnsavedChangesGuard(dirty: boolean, message = "You have unsaved scores. Leave without saving?") {
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    const linkClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!anchor || anchor.target === "_blank" || anchor.href === window.location.href) return
      if (!window.confirm(message)) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener("beforeunload", beforeUnload)
    document.addEventListener("click", linkClick, true)
    return () => {
      window.removeEventListener("beforeunload", beforeUnload)
      document.removeEventListener("click", linkClick, true)
    }
  }, [dirty, message])
}
