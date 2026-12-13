import type { Metadata } from "next"
import { AdminShell } from "@/components/layout/AdminShell"
import { AcademicSettings } from "@/features/admin/components/AcademicSettings"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"

export const metadata: Metadata = { title: "Academic Settings" }

export default function Page() {
  return (
    <AdminModeBoundary
      preview={<AdminShell title="Academic Settings"><PreviewDataRemoved feature="Academic settings" /></AdminShell>}
      integrated={<AdminShell title="Academic Settings" subtitle="Sessions, terms, score columns, grade scale and class teachers"><AcademicSettings /></AdminShell>}
    />
  )
}
