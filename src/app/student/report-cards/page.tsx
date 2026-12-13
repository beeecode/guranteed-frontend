import type { Metadata } from "next"
import { PreviewDataRemoved } from "@/features/admin/integration/PreviewDataRemoved"
import { ExamModeBoundary } from "@/features/exam/integration/ExamModeBoundary"
import { StudentReportCards } from "@/features/termResults/StudentReportCards"

export const metadata: Metadata = { title: "Report Cards" }

export default function StudentReportCardsPage() {
  return <ExamModeBoundary preview={<main className="min-h-screen bg-[#F9F5F1] px-4 py-16"><PreviewDataRemoved feature="Report cards" /></main>} integrated={<StudentReportCards />} />
}
