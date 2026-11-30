import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignClassRanks,
  buildPromotionRecommendations,
  calculateGrade,
  computeAttendanceSummary,
  computeStudentExamResult,
  parentOwnsStudent,
  validateMarkEntry,
} from './academicRules';
import type {
  Attendance,
  ExamMark,
  ExamResult,
  ExamSchedule,
  ParentStudent,
  SchoolClass,
  Student,
  StudentEnrollment,
} from './types';

test('calculateGrade computes accurate grade boundaries and absent status', () => {
  assert.equal(calculateGrade(94, 100, false).grade, 'A+');
  assert.equal(calculateGrade(82, 100, false).grade, 'A');
  assert.equal(calculateGrade(74, 100, false).grade, 'B+');
  assert.equal(calculateGrade(63, 100, false).grade, 'B');
  assert.equal(calculateGrade(52, 100, false).grade, 'C');
  assert.equal(calculateGrade(38, 100, false).grade, 'D');
  assert.equal(calculateGrade(28, 100, false).grade, 'F');
  assert.equal(calculateGrade(95, 100, true).grade, 'AB');
});

test('validateMarkEntry enforces bounds, absent normalization, and published lock', () => {
  assert.equal(validateMarkEntry(85, 100, false, 'draft').valid, true);
  assert.equal(validateMarkEntry(105, 100, false, 'draft').valid, false);
  assert.equal(validateMarkEntry(-2, 100, false, 'draft').valid, false);

  const absentResult = validateMarkEntry(50, 100, true, 'draft');
  assert.equal(absentResult.valid, true);
  assert.equal(absentResult.normalizedMarks, 0);

  const lockedResult = validateMarkEntry(80, 100, false, 'published');
  assert.equal(lockedResult.valid, false);
});

test('computeStudentExamResult aggregates totals and fails when any subject is below pass marks or absent', () => {
  const schedules: ExamSchedule[] = [
    {
      id: 1,
      exam_id: 2,
      school_class_id: 5,
      section_id: 9,
      subject_id: 1,
      exam_date: '2026-11-10',
      start_time: '09:00',
      end_time: '11:00',
      room_no: '201',
      max_marks: 100,
      pass_marks: 35,
    },
    {
      id: 2,
      exam_id: 2,
      school_class_id: 5,
      section_id: 9,
      subject_id: 2,
      exam_date: '2026-11-12',
      start_time: '09:00',
      end_time: '11:00',
      room_no: '201',
      max_marks: 100,
      pass_marks: 35,
    },
  ];

  const passingMarks: ExamMark[] = [
    {
      id: 1,
      exam_id: 2,
      exam_schedule_id: 1,
      student_id: 10,
      subject_id: 1,
      marks_obtained: 88,
      is_absent: false,
      grade: 'A',
      teacher_remarks: null,
      entered_by: 3,
      updated_at: '2026-11-15',
    },
    {
      id: 2,
      exam_id: 2,
      exam_schedule_id: 2,
      student_id: 10,
      subject_id: 2,
      marks_obtained: 92,
      is_absent: false,
      grade: 'A+',
      teacher_remarks: null,
      entered_by: 4,
      updated_at: '2026-11-15',
    },
  ];

  const passSummary = computeStudentExamResult(10, 2, 5, 9, passingMarks, schedules);
  assert.equal(passSummary.total_max_marks, 200);
  assert.equal(passSummary.total_obtained_marks, 180);
  assert.equal(passSummary.percentage, 90);
  assert.equal(passSummary.overall_grade, 'A+');
  assert.equal(passSummary.result_status, 'pass');

  const failingMarks: ExamMark[] = [
    passingMarks[0],
    { ...passingMarks[1], marks_obtained: 29, grade: 'F' },
  ];
  const failSummary = computeStudentExamResult(10, 2, 5, 9, failingMarks, schedules);
  assert.equal(failSummary.result_status, 'fail');
  assert.equal(failSummary.overall_grade, 'F');
});

test('assignClassRanks assigns competition ranks with tie handling and null rank for failing students', () => {
  const ranked = assignClassRanks([
    { id: 1, percentage: 92, result_status: 'pass' as const, class_rank: null },
    { id: 2, percentage: 92, result_status: 'pass' as const, class_rank: null },
    { id: 3, percentage: 85, result_status: 'pass' as const, class_rank: null },
    { id: 4, percentage: 41, result_status: 'fail' as const, class_rank: null },
  ]);

  assert.equal(ranked.find((r) => r.id === 1)?.class_rank, 1);
  assert.equal(ranked.find((r) => r.id === 2)?.class_rank, 1);
  assert.equal(ranked.find((r) => r.id === 3)?.class_rank, 3);
  assert.equal(ranked.find((r) => r.id === 4)?.class_rank, null);
});

test('buildPromotionRecommendations promotes passing regular students, graduates top grade, retains failures, and skips left students', () => {
  const classes: SchoolClass[] = [
    { id: 5, name: 'Class 5', numeric_level: 5 },
    { id: 6, name: 'Class 6', numeric_level: 6 },
    { id: 10, name: 'Class 10', numeric_level: 10 },
  ];
  const students: Student[] = [
    {
      id: 1,
      admission_no: 'OAK-001',
      first_name: 'Ananya',
      last_name: 'Sharma',
      dob: '2015-05-01',
      gender: 'female',
      blood_group: 'O+',
      address: '12 Elm',
      photo: null,
      status: 'active',
      left_date: null,
      leaving_reason: null,
      tc_number: null,
      created_at: '2025-04-01',
    },
    {
      id: 2,
      admission_no: 'OAK-002',
      first_name: 'Liam',
      last_name: 'Foster',
      dob: '2015-06-01',
      gender: 'male',
      blood_group: 'A+',
      address: '14 Elm',
      photo: null,
      status: 'active',
      left_date: null,
      leaving_reason: null,
      tc_number: null,
      created_at: '2025-04-01',
    },
    {
      id: 3,
      admission_no: 'OAK-003',
      first_name: 'Maya',
      last_name: 'Lin',
      dob: '2010-03-11',
      gender: 'female',
      blood_group: 'B+',
      address: '22 Pine',
      photo: null,
      status: 'active',
      left_date: null,
      leaving_reason: null,
      tc_number: null,
      created_at: '2024-04-01',
    },
    {
      id: 4,
      admission_no: 'OAK-004',
      first_name: 'Noah',
      last_name: 'Grant',
      dob: '2015-02-09',
      gender: 'male',
      blood_group: 'AB+',
      address: '8 Oak',
      photo: null,
      status: 'left',
      left_date: '2026-09-10',
      leaving_reason: 'Relocated',
      tc_number: 'TC-2026-01',
      created_at: '2025-04-01',
    },
  ];
  const enrollments: StudentEnrollment[] = [
    {
      id: 1,
      student_id: 1,
      academic_session_id: 2,
      school_class_id: 5,
      section_id: 9,
      roll_number: '01',
      promotion_status: 'studying',
      created_at: '2026-04-01',
    },
    {
      id: 2,
      student_id: 2,
      academic_session_id: 2,
      school_class_id: 5,
      section_id: 9,
      roll_number: '02',
      promotion_status: 'studying',
      created_at: '2026-04-01',
    },
    {
      id: 3,
      student_id: 3,
      academic_session_id: 2,
      school_class_id: 10,
      section_id: 19,
      roll_number: '01',
      promotion_status: 'studying',
      created_at: '2026-04-01',
    },
    {
      id: 4,
      student_id: 4,
      academic_session_id: 2,
      school_class_id: 5,
      section_id: 9,
      roll_number: '03',
      promotion_status: 'studying',
      created_at: '2026-04-01',
    },
  ];
  const results: ExamResult[] = [
    {
      id: 1,
      exam_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      total_max_marks: 500,
      total_obtained_marks: 455,
      percentage: 91,
      overall_grade: 'A+',
      result_status: 'pass',
      class_rank: 1,
      email_dispatched_at: null,
      updated_at: '2026-11-20',
    },
    {
      id: 2,
      exam_id: 2,
      student_id: 2,
      school_class_id: 5,
      section_id: 9,
      total_max_marks: 500,
      total_obtained_marks: 165,
      percentage: 33,
      overall_grade: 'F',
      result_status: 'fail',
      class_rank: null,
      email_dispatched_at: null,
      updated_at: '2026-11-20',
    },
    {
      id: 3,
      exam_id: 2,
      student_id: 3,
      school_class_id: 10,
      section_id: 19,
      total_max_marks: 500,
      total_obtained_marks: 430,
      percentage: 86,
      overall_grade: 'A',
      result_status: 'pass',
      class_rank: 1,
      email_dispatched_at: null,
      updated_at: '2026-11-20',
    },
  ];
  const attendance: Attendance[] = [
    {
      id: 1,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-01',
      status: 'present',
      marked_by: 3,
    },
    {
      id: 2,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-02',
      status: 'late',
      marked_by: 3,
    },
  ];

  const recs = buildPromotionRecommendations(
    enrollments,
    students,
    results,
    attendance,
    classes
  );

  // Left student (id 4) must be excluded
  assert.equal(recs.length, 3);
  assert.equal(recs.find((r) => r.student_id === 1)?.recommended_action, 'promote');
  assert.equal(recs.find((r) => r.student_id === 1)?.target_class_id, 6);
  assert.equal(recs.find((r) => r.student_id === 2)?.recommended_action, 'retain');
  assert.equal(recs.find((r) => r.student_id === 2)?.target_class_id, 5);
  assert.equal(recs.find((r) => r.student_id === 3)?.recommended_action, 'graduate');
  assert.equal(recs.find((r) => r.student_id === 3)?.target_class_id, null);
});

test('computeAttendanceSummary and parentOwnsStudent enforce accurate calculations and ownership', () => {
  const summary = computeAttendanceSummary([
    {
      id: 1,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-01',
      status: 'present',
      marked_by: 3,
    },
    {
      id: 2,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-02',
      status: 'absent',
      marked_by: 3,
    },
    {
      id: 3,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-03',
      status: 'late',
      marked_by: 3,
    },
    {
      id: 4,
      academic_session_id: 2,
      student_id: 1,
      school_class_id: 5,
      section_id: 9,
      attendance_date: '2026-11-04',
      status: 'excused',
      marked_by: 3,
    },
  ]);
  assert.equal(summary.total, 4);
  assert.equal(summary.present, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.percentage, 50);

  const links: ParentStudent[] = [
    { id: 1, parent_id: 7, student_id: 1, relationship: 'mother', is_primary_contact: true },
  ];
  assert.equal(parentOwnsStudent(7, 1, links), true);
  assert.equal(parentOwnsStudent(7, 2, links), false);
});
