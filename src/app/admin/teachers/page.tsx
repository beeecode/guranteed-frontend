import type { Metadata } from "next"
import { AdminShell } from "@/components/layout/AdminShell"
import { TeachersManager } from "@/features/admin/components/TeachersManager"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"

export const metadata: Metadata = { title: "Teachers" }

export default function Page() {
  return (
    <AdminModeBoundary
      preview={<AdminShell title="Teachers"><PreviewDataRemoved feature="Teacher management" /></AdminShell>}
      integrated={<AdminShell title="Teachers" subtitle="Teacher logins and the classes and subjects they score"><TeachersManager /></AdminShell>}
    />
  )
}
