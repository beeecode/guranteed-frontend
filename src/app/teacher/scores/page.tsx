import type { Metadata } from "next"
import { TeacherShell } from "@/components/layout/TeacherShell"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { ScoreEntryWorkspace } from "@/features/scores/ScoreEntryWorkspace"

export const metadata: Metadata = { title: "Enter Scores" }

export default function Page() {
  return (
    <AdminModeBoundary
      area="Teacher portal"
      preview={<TeacherShell title="Enter Scores"><PreviewDataRemoved feature="Score entry" /></TeacherShell>}
      integrated={<TeacherShell title="Enter Scores" subtitle="CA and examination scores for your classes"><ScoreEntryWorkspace portal="teacher" /></TeacherShell>}
    />
  )
}
