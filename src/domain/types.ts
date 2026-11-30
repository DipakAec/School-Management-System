export type UserRole = 'admin' | 'principal' | 'teacher' | 'staff' | 'parent';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar: string | null;
  is_active: boolean;
  created_at: string;
}

export interface StoredUser extends User {
  password_hash: string;
}

export interface AcademicSession {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface SchoolClass {
  id: number;
  name: string;
  numeric_level: number;
}

export interface Section {
  id: number;
  school_class_id: number;
  name: string;
  room_number: string;
}

export type SubjectType = 'theory' | 'practical' | 'both';

export interface Subject {
  id: number;
  name: string;
  code: string;
  type: SubjectType;
}

export interface ClassSubjectTeacher {
  id: number;
  academic_session_id: number;
  school_class_id: number;
  section_id: number;
  subject_id: number;
  teacher_id: number;
  is_class_teacher: boolean;
}

export type StudentStatus = 'active' | 'graduated' | 'left' | 'suspended';

export interface Student {
  id: number;
  admission_no: string;
  first_name: string;
  last_name: string;
  dob: string;
  gender: 'male' | 'female' | 'other';
  blood_group: string;
  address: string;
  photo: string | null;
  status: StudentStatus;
  left_date: string | null;
  leaving_reason: string | null;
  tc_number: string | null;
  created_at: string;
}

export type ParentRelationship = 'father' | 'mother' | 'guardian';

export interface ParentStudent {
  id: number;
  parent_id: number;
  student_id: number;
  relationship: ParentRelationship;
  is_primary_contact: boolean;
}

export type PromotionStatus = 'studying' | 'promoted' | 'detained' | 'graduated';

export interface StudentEnrollment {
  id: number;
  student_id: number;
  academic_session_id: number;
  school_class_id: number;
  section_id: number;
  roll_number: string;
  promotion_status: PromotionStatus;
  created_at: string;
}

export interface DailyTeachingLog {
  id: number;
  academic_session_id: number;
  school_class_id: number;
  section_id: number;
  subject_id: number;
  teacher_id: number;
  teaching_date: string;
  topic_taught: string;
  classwork_summary: string;
  homework_assigned: string | null;
  attachment_path: string | null;
  created_at: string;
}

export type ExamResultStatus = 'draft' | 'submitted_for_approval' | 'published';

export interface Exam {
  id: number;
  academic_session_id: number;
  name: string;
  start_date: string;
  end_date: string;
  result_status: ExamResultStatus;
  approved_by: number | null;
  approved_at: string | null;
  created_at: string;
}

export interface ExamSchedule {
  id: number;
  exam_id: number;
  school_class_id: number;
  section_id: number;
  subject_id: number;
  exam_date: string;
  start_time: string;
  end_time: string;
  room_no: string;
  max_marks: number;
  pass_marks: number;
}

export interface ExamMark {
  id: number;
  exam_id: number;
  exam_schedule_id: number;
  student_id: number;
  subject_id: number;
  marks_obtained: number;
  is_absent: boolean;
  grade: string;
  teacher_remarks: string | null;
  entered_by: number;
  updated_at: string;
}

export interface ExamResult {
  id: number;
  exam_id: number;
  student_id: number;
  school_class_id: number;
  section_id: number;
  total_max_marks: number;
  total_obtained_marks: number;
  percentage: number;
  overall_grade: string;
  result_status: 'pass' | 'fail';
  class_rank: number | null;
  email_dispatched_at: string | null;
  updated_at: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface Attendance {
  id: number;
  academic_session_id: number;
  student_id: number;
  school_class_id: number;
  section_id: number;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by: number;
}

export type NoticeAudience = 'all' | 'teachers' | 'parents' | 'staff';

export interface Notice {
  id: number;
  title: string;
  content: string;
  target_audience: NoticeAudience;
  school_class_id: number | null;
  published_by: number;
  published_at: string;
}

export type FeeInvoiceStatus = 'paid' | 'unpaid' | 'overdue';

export interface FeeInvoice {
  id: number;
  student_id: number;
  academic_session_id: number;
  title: string;
  amount: number;
  due_date: string;
  status: FeeInvoiceStatus;
  paid_at: string | null;
  receipt_no: string | null;
}

export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: number;
  student_id: number;
  parent_id: number;
  from_date: string;
  to_date: string;
  reason: string;
  status: LeaveRequestStatus;
  reviewed_by: number | null;
  created_at: string;
}

export interface EmailDispatchLog {
  id: number;
  exam_id: number;
  student_id: number;
  parent_id: number;
  parent_email: string;
  student_name: string;
  pdf_filename: string;
  status: 'queued' | 'dispatched';
  dispatched_at: string;
}

export interface SchoolDatabase {
  users: StoredUser[];
  academic_sessions: AcademicSession[];
  school_classes: SchoolClass[];
  sections: Section[];
  subjects: Subject[];
  class_subject_teacher: ClassSubjectTeacher[];
  students: Student[];
  parent_student: ParentStudent[];
  student_enrollments: StudentEnrollment[];
  daily_teaching_logs: DailyTeachingLog[];
  exams: Exam[];
  exam_schedules: ExamSchedule[];
  exam_marks: ExamMark[];
  exam_results: ExamResult[];
  attendances: Attendance[];
  notices: Notice[];
  fee_invoices: FeeInvoice[];
  leave_requests: LeaveRequest[];
  email_dispatch_logs: EmailDispatchLog[];
}

export interface PortalBootstrapPayload {
  currentUser: User;
  activeSession: AcademicSession;
  users: User[];
  academic_sessions: AcademicSession[];
  school_classes: SchoolClass[];
  sections: Section[];
  subjects: Subject[];
  class_subject_teacher: ClassSubjectTeacher[];
  students: Student[];
  parent_student: ParentStudent[];
  student_enrollments: StudentEnrollment[];
  daily_teaching_logs: DailyTeachingLog[];
  exams: Exam[];
  exam_schedules: ExamSchedule[];
  exam_marks: ExamMark[];
  exam_results: ExamResult[];
  attendances: Attendance[];
  notices: Notice[];
  fee_invoices: FeeInvoice[];
  leave_requests: LeaveRequest[];
  email_dispatch_logs: EmailDispatchLog[];
}

export type PromotionAction = 'promote' | 'graduate' | 'retain';

export interface PromotionCandidate {
  student_id: number;
  enrollment_id: number;
  admission_no: string;
  student_name: string;
  roll_number: string;
  exam_status: 'pass' | 'fail' | 'no_result';
  percentage: number | null;
  attendance_percentage: number;
  recommended_action: PromotionAction;
  target_class_id: number | null;
  target_class_name: string | null;
}
