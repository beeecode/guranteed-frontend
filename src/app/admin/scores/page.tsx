import type { Metadata } from "next"
import { AdminShell } from "@/components/layout/AdminShell"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { ScoreEntryWorkspace } from "@/features/scores/ScoreEntryWorkspace"

export const metadata: Metadata = { title: "Score Entry" }

export default function Page() {
  return (
    <AdminModeBoundary
      preview={<AdminShell title="Score Entry"><PreviewDataRemoved feature="Score entry" /></AdminShell>}
      integrated={<AdminShell title="Score Entry" subtitle="View or correct any class's term scores"><ScoreEntryWorkspace portal="admin" /></AdminShell>}
    />
  )
}
