/**
 * Term report cards (API migration 017): shapes returned by /api/results/*,
 * /api/admin/academic/grade-scale, /api/admin/class-teachers and /api/student/term-results.
 * Every number here is computed by the server (lib/termResults.js); screens only display it.
 */

export interface GradeBand { id?: number; grade: string; min_score: number; remark: string }
export interface ClassLevelRef { id: number; code: string; name: string }
export interface ReportComponent { id: number; code: string; name: string; max_score: number; sort_order: number; is_exam: boolean }
export interface ReportTerm { id: number; name: string; term_number: number; is_current: boolean; session_name: string | null }

export interface ResultsTerm { id: number; session_id: number; term_number: number; name: string; is_current: boolean }
export interface ResultsSession { id: number; name: string; terms: ResultsTerm[] }
export interface ResultsContext {
  role: "admin" | "teacher"
  sessions: ResultsSession[]
  current_term: (ResultsTerm & { session_name: string | null }) | null
  grade_scale: GradeBand[]
  class_levels: ClassLevelRef[]
}

export interface SubjectResult {
  scores: Record<string, number>
  total: number
  /** Every score column has a value. */
  complete: boolean
  grade: string | null
  remark: string | null
  position: number | null
}

export interface ReportStudent {
  id: string
  full_name: string
  student_id: string | null
  /** false: left the class but has scores this term. */
  in_class: boolean
  subjects: Record<string, SubjectResult>
  total: number | null
  subject_count: number
  average: number | null
  grade: string | null
  remark: string | null
  position: number | null
  class_teacher_comment: string | null
  principal_comment: string | null
}

export interface SubjectStat { id: number; name: string; count: number; average: number | null; highest: number | null; lowest: number | null }
export interface ReleaseState { released: boolean; released_at: string | null }
export interface PersonRef { id: string; full_name: string }

export interface Broadsheet {
  term: ReportTerm
  class_level: ClassLevelRef
  components: ReportComponent[]
  grade_scale: GradeBand[]
  max_total: number
  subjects: SubjectStat[]
  students: ReportStudent[]
  ranked_count: number
  class_average: number | null
  release: ReleaseState
  class_teacher: PersonRef | null
}

export interface StudentReportListItem {
  term_id: number
  term_name: string
  term_number: number | null
  session_name: string | null
  class_level: Partial<ClassLevelRef> & { id: number }
  released_at: string | null
}

export interface StudentReport {
  term: ReportTerm
  class_level: ClassLevelRef
  components: ReportComponent[]
  grade_scale: GradeBand[]
  max_total: number
  subjects: SubjectStat[]
  class_size: number
  class_average: number | null
  class_teacher: PersonRef | null
  released_at: string | null
  student: ReportStudent
}

export interface ClassTeacherRow { class_level_id: number; teacher: (PersonRef & { is_active: boolean }) | null }
