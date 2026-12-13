"use client"

/** /teacher/login — teachers sign in with the email and password the administrator gave them. */

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ClipboardPen, Eye, EyeOff } from "lucide-react"
import { Spinner } from "@/components/ui/Spinner"
import { usePortalLogin } from "../hooks/usePortalLogin"
import { returnPath } from "../returnPath"
import { AuthModeNotice } from "./AuthModeNotice"

export function TeacherLogin() {
  const router = useRouter()
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ email: "", password: "" })
  const { loading, error, mode, submit } = usePortalLogin({
    portal: "teacher",
    identifier: form.email,
    password: form.password,
    onSuccess: () => router.push(returnPath("/teacher", "/teacher/dashboard")),
    validationMessage: "Please enter your email and password.",
  })
  const input = "w-full rounded-xl border border-[#D9C6B2] px-4 py-3.5 text-sm transition-all focus:border-[#1F3A2E] focus:outline-none focus:ring-2 focus:ring-[#1F3A2E]/30"

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F9F5F1] px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1F3A2E]/10"><ClipboardPen className="h-7 w-7 text-[#1F3A2E]" /></div>
          <h1 className="mb-2 font-heading text-3xl font-bold text-gray-900">Teacher Login</h1>
          <p className="text-sm text-gray-500">Sign in to enter CA and examination scores for your classes.</p>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <AuthModeNotice mode={mode} />
          {error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Email address</span>
            <input type="email" required autoComplete="username" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={input} placeholder="you@school.example" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-gray-700">Password</span>
            <span className="relative block">
              <input type={show ? "text" : "password"} required autoComplete="current-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={`${input} pr-12`} placeholder="Enter your password" />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </span>
          </label>
          <p className="text-xs text-gray-500">Forgot your password? Ask the school administrator to reset it.</p>
          <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F3A2E] py-3.5 text-base font-medium text-white shadow-md transition-all hover:bg-[#16291f] disabled:opacity-60">
            {loading ? <><Spinner /> {mode === "integration" ? "Signing in…" : "Opening preview…"}</> : mode === "integration" ? "Sign in to Teacher Portal" : "Open Teacher Preview"}
          </button>
        </form>
        <div className="mt-8 border-t border-gray-100 pt-6 text-center">
          <Link href="/cbt" className="inline-flex items-center gap-1.5 text-sm text-gray-400 transition-colors hover:text-[#1F3A2E]"><ArrowLeft className="h-4 w-4" /> Back to Portal Selection</Link>
        </div>
      </div>
    </div>
  )
}
