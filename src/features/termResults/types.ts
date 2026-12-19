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
  /** Migration 018: null until entered. */
  days_present: number | null
  /** Migration 018: trait key to rating 1-5 (only rated traits). */
  ratings: Record<string, number>
  /** Migration 019: typed by an administrator; null until set (or before 019). */
  admission_no?: string | null
  /** Migration 019: JPEG data URL; only on the student's own report (staff load photos separately). */
  photo?: string | null
}

export interface SubjectStat { id: number; name: string; count: number; average: number | null; highest: number | null; lowest: number | null }
export interface ReleaseState { released: boolean; released_at: string | null }
/** Migration 018: per-term report card details. */
export interface ReportSettings { school_days: number | null; next_term_begins: string | null }
export interface RatingTrait { key: string; label: string; group: "psychomotor" | "affective" }
export interface RatingLevel { value: number; label: string }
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
  /** false until migration 018 is applied (attendance and ratings cannot be entered). */
  extras_ready: boolean
  settings: ReportSettings
  rating_traits: RatingTrait[]
  rating_scale: RatingLevel[]
  /** false until migration 019 is applied (no admission numbers or photos yet). */
  profiles_ready?: boolean
  /** false until migration 020 is applied (subjects stay A–Z and cannot be arranged). */
  subject_order_ready?: boolean
}

/** Migration 021: images printed on a report sheet (PNG data URLs; null when not uploaded). */
export interface SheetSignatures {
  class_teacher: string | null
  head_teacher: string | null
  school_stamp: string | null
}
/** One uploaded signature or stamp. */
export interface SignatureInfo { image: string | null; updated_at: string | null }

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
  settings: ReportSettings
  rating_traits: RatingTrait[]
  rating_scale: RatingLevel[]
  /** Migration 021: absent from older APIs; all null until 021 is applied or uploaded. */
  signatures?: SheetSignatures
  student: ReportStudent
}

export interface ClassTeacherRow { class_level_id: number; teacher: (PersonRef & { is_active: boolean }) | null }
