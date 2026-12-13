import type { Metadata } from "next"
import { TeacherLogin } from "@/features/auth/components/TeacherLogin"

export const metadata: Metadata = { title: "Teacher Login" }

export default function TeacherLoginPage() {
  return <TeacherLogin />
}
