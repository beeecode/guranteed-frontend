import type { Metadata } from "next"
import { TeacherShell } from "@/components/layout/TeacherShell"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { ResultsWorkspace } from "@/features/termResults/ResultsWorkspace"

export const metadata: Metadata = { title: "Class Results" }

export default function Page() {
  return (
    <AdminModeBoundary
      area="Teacher portal"
      preview={<TeacherShell title="Class Results"><PreviewDataRemoved feature="Class results" /></TeacherShell>}
      integrated={<TeacherShell title="Class Results" subtitle="Broadsheet and report card comments for your class"><ResultsWorkspace portal="teacher" /></TeacherShell>}
    />
  )
}
