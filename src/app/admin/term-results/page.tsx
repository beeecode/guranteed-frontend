import type { Metadata } from "next"
import { AdminShell } from "@/components/layout/AdminShell"
import { AdminModeBoundary } from "@/features/admin/integration/AdminModeBoundary"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { ResultsWorkspace } from "@/features/termResults/ResultsWorkspace"

export const metadata: Metadata = { title: "Term Results" }

export default function Page() {
  return (
    <AdminModeBoundary
      preview={<AdminShell title="Term Results"><PreviewDataRemoved feature="Term results" /></AdminShell>}
      integrated={<AdminShell title="Term Results" subtitle="Broadsheets, report card comments and releasing results to students"><ResultsWorkspace portal="admin" /></AdminShell>}
    />
  )
}
