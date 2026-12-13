import type { Metadata } from "next"
import { TeacherShell } from "@/components/layout/TeacherShell"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { TeacherDashboard } from "@/features/teacher/TeacherDashboard"

export const metadata: Metadata = { title: "Teacher Dashboard" }

export default function Page() {
  return (
    <AdminModeBoundary
      area="Teacher portal"
      preview={<TeacherShell title="Dashboard"><PreviewDataRemoved feature="The teacher portal" /></TeacherShell>}
      integrated={<TeacherShell title="Dashboard" subtitle="Your classes and subjects this term"><TeacherDashboard /></TeacherShell>}
    />
  )
}
