"use client"

/** Sidebar + top bar frame for the teacher portal (score entry and class results). */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ClipboardPen, FileSpreadsheet, GraduationCap, KeyRound, LayoutDashboard, LogOut, Menu, PenLine } from "lucide-react"
import { bffClient } from "@/lib/api/bffClient"
import { ChangePasswordModal } from "@/features/teacher/ChangePasswordModal"
import { SignatureModal } from "@/features/termResults/Signatures"
import type { SignatureInfo } from "@/features/termResults/types"

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/teacher/dashboard" },
  { label: "Enter Scores", icon: ClipboardPen, path: "/teacher/scores" },
  { label: "Class Results", icon: FileSpreadsheet, path: "/teacher/results" },
]
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "T"

export function TeacherShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle?: string }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [signatureOpen, setSignatureOpen] = useState(false)
  // Migration 021: the teacher's own signature on their class's report sheets.
  const loadSignature = useCallback(async () => (await bffClient.action<{ signature: SignatureInfo }>("results-my-signature")).signature, [])
  const saveSignature = useCallback(async (image: string | null) => (await bffClient.action<{ signature: SignatureInfo }>("results-my-signature-save", { payload: { image } })).signature, [])
  const [name, setName] = useState("")
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    let active = true
    // One retry: a session refresh by another tab can briefly conflict.
    const read = () => bffClient.session<{ full_name?: string }>()
    void read()
      .catch(async () => { await new Promise((resolve) => setTimeout(resolve, 800)); return read() })
      .then((user) => { if (active) setName(user.full_name?.trim() || "Teacher") })
      .catch(() => { if (active) setName("Teacher") })
    return () => { active = false }
  }, [])

  const signOut = async () => {
    try { await bffClient.logout() } catch { /* already signed out */ }
    router.replace("/teacher/login")
  }

  return (
    <div className="flex min-h-screen bg-[#F9F5F1]">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto bg-[#1F3A2E] transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:flex-shrink-0 lg:self-start lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20"><GraduationCap className="h-5 w-5 text-white" /></div>
          <div>
            <div className="font-heading text-sm font-semibold text-white">Guaranteed Future Model School</div>
            <div className="text-xs text-white/50">Teacher Portal</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => (
            <Link key={item.path} href={item.path} onClick={() => setSidebarOpen(false)} className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all ${pathname === item.path ? "bg-white text-[#1F3A2E] shadow-md" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>
              <item.icon className="h-[18px] w-[18px]" /> {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white">{name ? initialsOf(name) : ""}</div>
            <div>
              <div className="text-sm font-medium text-white">{name || "Loading…"}</div>
              <div className="text-xs text-white/50">Teacher</div>
            </div>
          </div>
          <button type="button" onClick={() => setSignatureOpen(true)} className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white/60 transition-all hover:bg-white/10 hover:text-white">
            <PenLine className="h-4 w-4" /> My signature
          </button>
          <button type="button" onClick={() => setPasswordOpen(true)} className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white/60 transition-all hover:bg-white/10 hover:text-white">
            <KeyRound className="h-4 w-4" /> Change password
          </button>
          <button type="button" onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white/60 transition-all hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>
      {sidebarOpen ? <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} /> : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-gray-100 bg-white px-4 py-4 sm:px-6">
          <button type="button" aria-label="Open menu" onClick={() => setSidebarOpen(true)} className="rounded-xl p-2 text-gray-600 hover:bg-gray-100 lg:hidden"><Menu className="h-5 w-5" /></button>
          <div className="flex-1">
            <h1 className="font-heading text-lg font-bold leading-none text-gray-900">{title}</h1>
            {subtitle ? <p className="mt-0.5 text-xs text-gray-400">{subtitle}</p> : null}
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F3A2E] text-xs font-semibold text-white">{name ? initialsOf(name) : ""}</div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
      {passwordOpen ? <ChangePasswordModal onClose={() => setPasswordOpen(false)} /> : null}
      {signatureOpen ? (
        <SignatureModal
          title="My signature"
          description="Draw your signature below with a finger, stylus, or mouse. It is printed on the report sheets of the class you are class teacher of, including copies students print at home."
          name="your signature"
          load={loadSignature}
          save={saveSignature}
          onClose={() => setSignatureOpen(false)}
        />
      ) : null}
    </div>
  )
}
