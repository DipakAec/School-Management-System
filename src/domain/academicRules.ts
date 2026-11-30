import type {
  Attendance,
  ExamMark,
  ExamResult,
  ExamResultStatus,
  ExamSchedule,
  ParentStudent,
  PromotionAction,
  PromotionCandidate,
  SchoolClass,
  Student,
  StudentEnrollment,
} from './types';

export interface GradeInfo {
  grade: string;
  label: string;
  points: number;
}

export function calculateGrade(
  marksObtained: number,
  maxMarks: number,
  isAbsent: boolean
): GradeInfo {
  if (isAbsent) {
    return { grade: 'AB', label: 'Absent', points: 0 };
  }
  if (maxMarks <= 0) {
    return { grade: 'F', label: 'Needs Improvement', points: 0 };
  }
  const pct = (marksObtained / maxMarks) * 100;
  if (pct >= 90) return { grade: 'A+', label: 'Outstanding', points: 4.0 };
  if (pct >= 80) return { grade: 'A', label: 'Excellent', points: 3.7 };
  if (pct >= 70) return { grade: 'B+', label: 'Very Good', points: 3.3 };
  if (pct >= 60) return { grade: 'B', label: 'Good', points: 3.0 };
  if (pct >= 50) return { grade: 'C', label: 'Satisfactory', points: 2.3 };
  if (pct >= 35) return { grade: 'D', label: 'Pass', points: 1.7 };
  return { grade: 'F', label: 'Fail', points: 0 };
}

export interface MarkValidationResult {
  valid: boolean;
  error?: string;
  normalizedMarks: number;
}

export function validateMarkEntry(
  marksObtained: number,
  maxMarks: number,
  isAbsent: boolean,
  examStatus: ExamResultStatus
): MarkValidationResult {
  if (examStatus === 'published') {
    return {
      valid: false,
      error: 'Published examination results are locked and cannot be modified.',
      normalizedMarks: marksObtained,
    };
  }
  if (isAbsent) {
    return { valid: true, normalizedMarks: 0 };
  }
  if (!Number.isFinite(marksObtained) || marksObtained < 0) {
    return {
      valid: false,
      error: 'Marks obtained must be a non-negative number.',
      normalizedMarks: 0,
    };
  }
  if (marksObtained > maxMarks) {
    return {
      valid: false,
      error: `Marks obtained (${marksObtained}) cannot exceed maximum marks (${maxMarks}).`,
      normalizedMarks: marksObtained,
    };
  }
  return {
    valid: true,
    normalizedMarks: Math.round(marksObtained * 100) / 100,
  };
}

export function computeStudentExamResult(
  studentId: number,
  examId: number,
  schoolClassId: number,
  sectionId: number,
  studentMarks: ExamMark[],
  classSchedules: ExamSchedule[]
): Omit<ExamResult, 'id' | 'class_rank' | 'email_dispatched_at' | 'updated_at'> {
  const scheduleById = new Map(classSchedules.map((s) => [s.id, s]));
  let totalMax = 0;
  let totalObtained = 0;
  let allPassed = classSchedules.length > 0;

  for (const schedule of classSchedules) {
    totalMax += schedule.max_marks;
    const mark = studentMarks.find(
      (m) => m.exam_schedule_id === schedule.id || m.subject_id === schedule.subject_id
    );
    if (!mark || mark.is_absent) {
      allPassed = false;
      continue;
    }
    const sched = scheduleById.get(schedule.id)!;
    totalObtained += mark.marks_obtained;
    if (mark.marks_obtained < sched.pass_marks) {
      allPassed = false;
    }
  }

  const percentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;
  const overallGrade = allPassed
    ? calculateGrade(totalObtained, totalMax, false).grade
    : 'F';

  return {
    exam_id: examId,
    student_id: studentId,
    school_class_id: schoolClassId,
    section_id: sectionId,
    total_max_marks: Math.round(totalMax * 100) / 100,
    total_obtained_marks: Math.round(totalObtained * 100) / 100,
    percentage,
    overall_grade: overallGrade,
    result_status: allPassed && percentage >= 35 ? 'pass' : 'fail',
  };
}

export function assignClassRanks<
  T extends { percentage: number; result_status: 'pass' | 'fail'; class_rank: number | null }
>(results: T[]): T[] {
  const passing = results
    .filter((r) => r.result_status === 'pass')
    .sort((a, b) => b.percentage - a.percentage);

  const rankMap = new Map<T, number>();
  let currentRank = 0;
  let lastPct: number | null = null;
  passing.forEach((item, index) => {
    if (lastPct === null || item.percentage < lastPct) {
      currentRank = index + 1;
      lastPct = item.percentage;
    }
    rankMap.set(item, currentRank);
  });

  return results.map((item) => ({
    ...item,
    class_rank: item.result_status === 'pass' ? (rankMap.get(item) ?? null) : null,
  }));
}

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  percentage: number;
}

export function computeAttendanceSummary(records: Attendance[]): AttendanceSummary {
  const total = records.length;
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const r of records) {
    if (r.status === 'present') present++;
    else if (r.status === 'absent') absent++;
    else if (r.status === 'late') late++;
    else if (r.status === 'excused') excused++;
  }

  // Late counts as attended for institutional attendance percentage
  const attended = present + late;
  const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : 100;

  return { total, present, absent, late, excused, percentage };
}

export function buildPromotionRecommendations(
  enrollments: StudentEnrollment[],
  students: Student[],
  finalResults: ExamResult[],
  attendanceRecords: Attendance[],
  classes: SchoolClass[]
): PromotionCandidate[] {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const resultMap = new Map(finalResults.map((r) => [r.student_id, r]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const maxNumericLevel = classes.reduce((max, c) => Math.max(max, c.numeric_level), 0);

  const candidates: PromotionCandidate[] = [];

  for (const enrollment of enrollments) {
    const student = studentMap.get(enrollment.student_id);
    if (!student || student.status !== 'active') {
      continue;
    }

    const sourceClass = classMap.get(enrollment.school_class_id);
    const result = resultMap.get(student.id);
    const studentAttendance = attendanceRecords.filter(
      (a) =>
        a.student_id === student.id &&
        a.academic_session_id === enrollment.academic_session_id
    );
    const attendanceSummary = computeAttendanceSummary(studentAttendance);

    const examStatus: 'pass' | 'fail' | 'no_result' = result
      ? result.result_status
      : 'no_result';

    let recommendedAction: PromotionAction = 'promote';
    let targetClass: SchoolClass | undefined;

    if (examStatus === 'fail') {
      recommendedAction = 'retain';
      targetClass = sourceClass;
    } else if (sourceClass && sourceClass.numeric_level >= maxNumericLevel) {
      recommendedAction = 'graduate';
      targetClass = undefined;
    } else {
      recommendedAction = 'promote';
      const nextLevel = (sourceClass?.numeric_level ?? 0) + 1;
      targetClass = classes.find((c) => c.numeric_level === nextLevel);
    }

    candidates.push({
      student_id: student.id,
      enrollment_id: enrollment.id,
      admission_no: student.admission_no,
      student_name: `${student.first_name} ${student.last_name}`,
      roll_number: enrollment.roll_number,
      exam_status: examStatus,
      percentage: result ? result.percentage : null,
      attendance_percentage: attendanceSummary.percentage,
      recommended_action: recommendedAction,
      target_class_id: targetClass ? targetClass.id : null,
      target_class_name: targetClass ? targetClass.name : null,
    });
  }

  return candidates.sort((a, b) => a.roll_number.localeCompare(b.roll_number));
}

export function parentOwnsStudent(
  parentId: number,
  studentId: number,
  links: ParentStudent[]
): boolean {
  return links.some((l) => l.parent_id === parentId && l.student_id === studentId);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}
