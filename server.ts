import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  createAuthMiddleware,
  createSession,
  hashPassword,
  requireRole,
  revokeSession,
  sanitizeUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import { getDb, nextId, runTransaction } from './server/db';
import {
  assignClassRanks,
  buildPromotionRecommendations,
  calculateGrade,
  computeStudentExamResult,
  parentOwnsStudent,
  validateMarkEntry,
} from './src/domain/academicRules';
import type {
  AttendanceStatus,
  ExamResult,
  NoticeAudience,
  PortalBootstrapPayload,
  PromotionAction,
  UserRole,
} from './src/domain/types';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const DEMO_EMAILS = new Set([
  'admin@school.edu',
  'principal@school.edu',
  'classteacher@school.edu',
  'teacher1@school.edu',
  'teacher2@school.edu',
  'staff@school.edu',
  'parent@school.edu',
]);

function isNonEmptyString(val: unknown, maxLen = 500): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function isIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function buildBootstrapPayload(userId: number): PortalBootstrapPayload {
  const db = getDb();
  const user = db.users.find((u) => u.id === userId)!;
  const activeSession =
    db.academic_sessions.find((s) => s.is_active) ?? db.academic_sessions[db.academic_sessions.length - 1];

  const safeUsers = db.users.map(sanitizeUser);

  if (user.role === 'parent') {
    const ownedLinks = db.parent_student.filter((ps) => ps.parent_id === user.id);
    const ownedStudentIds = new Set(ownedLinks.map((ps) => ps.student_id));
    const ownedStudents = db.students.filter((s) => ownedStudentIds.has(s.id));
    const ownedEnrollments = db.student_enrollments.filter((e) =>
      ownedStudentIds.has(e.student_id)
    );
    const ownedClassSectionKeys = new Set(
      ownedEnrollments.map((e) => `${e.school_class_id}-${e.section_id}`)
    );
    const ownedClassIds = new Set(ownedEnrollments.map((e) => e.school_class_id));

    const publishedExamIds = new Set(
      db.exams.filter((ex) => ex.result_status === 'published').map((ex) => ex.id)
    );

    // Parents see only faculty + self, never other families' personal details
    const visibleUsers = safeUsers.filter(
      (u) => u.id === user.id || u.role !== 'parent'
    );

    return {
      currentUser: sanitizeUser(user),
      activeSession,
      users: visibleUsers,
      academic_sessions: db.academic_sessions,
      school_classes: db.school_classes,
      sections: db.sections,
      subjects: db.subjects,
      class_subject_teacher: db.class_subject_teacher.filter((a) =>
        ownedClassSectionKeys.has(`${a.school_class_id}-${a.section_id}`)
      ),
      students: ownedStudents,
      parent_student: ownedLinks,
      student_enrollments: ownedEnrollments,
      daily_teaching_logs: db.daily_teaching_logs.filter((l) =>
        ownedClassSectionKeys.has(`${l.school_class_id}-${l.section_id}`)
      ),
      exams: db.exams,
      exam_schedules: db.exam_schedules.filter((sc) =>
        ownedClassSectionKeys.has(`${sc.school_class_id}-${sc.section_id}`)
      ),
      exam_marks: db.exam_marks.filter(
        (m) => ownedStudentIds.has(m.student_id) && publishedExamIds.has(m.exam_id)
      ),
      exam_results: db.exam_results.filter(
        (r) => ownedStudentIds.has(r.student_id) && publishedExamIds.has(r.exam_id)
      ),
      attendances: db.attendances.filter((a) => ownedStudentIds.has(a.student_id)),
      notices: db.notices.filter(
        (n) =>
          (n.target_audience === 'all' || n.target_audience === 'parents') &&
          (n.school_class_id === null || ownedClassIds.has(n.school_class_id))
      ),
      fee_invoices: db.fee_invoices.filter((f) => ownedStudentIds.has(f.student_id)),
      leave_requests: db.leave_requests.filter((lr) => ownedStudentIds.has(lr.student_id)),
      email_dispatch_logs: db.email_dispatch_logs.filter((d) => d.parent_id === user.id),
    };
  }

  return {
    currentUser: sanitizeUser(user),
    activeSession,
    users: safeUsers,
    academic_sessions: db.academic_sessions,
    school_classes: db.school_classes,
    sections: db.sections,
    subjects: db.subjects,
    class_subject_teacher: db.class_subject_teacher,
    students: db.students,
    parent_student: db.parent_student,
    student_enrollments: db.student_enrollments,
    daily_teaching_logs: db.daily_teaching_logs,
    exams: db.exams,
    exam_schedules: db.exam_schedules,
    exam_marks: db.exam_marks,
    exam_results: db.exam_results,
    attendances: db.attendances,
    notices: db.notices,
    fee_invoices: db.fee_invoices,
    leave_requests: db.leave_requests,
    email_dispatch_logs: db.email_dispatch_logs,
  };
}

function recalculateExamResultsForClass(
  db: ReturnType<typeof getDb>,
  examId: number,
  schoolClassId: number,
  sectionId: number
) {
  const exam = db.exams.find((e) => e.id === examId);
  if (!exam) return;

  const classSchedules = db.exam_schedules.filter(
    (s) =>
      s.exam_id === examId &&
      s.school_class_id === schoolClassId &&
      s.section_id === sectionId
  );
  if (classSchedules.length === 0) return;

  const enrollments = db.student_enrollments.filter((enr) => {
    if (
      enr.academic_session_id !== exam.academic_session_id ||
      enr.school_class_id !== schoolClassId ||
      enr.section_id !== sectionId
    ) {
      return false;
    }
    const st = db.students.find((s) => s.id === enr.student_id);
    return st && st.status === 'active';
  });

  // Remove old results for this exam+class+section
  db.exam_results = db.exam_results.filter(
    (r) =>
      !(
        r.exam_id === examId &&
        r.school_class_id === schoolClassId &&
        r.section_id === sectionId
      )
  );

  const nowIso = new Date().toISOString();
  const buffer: ExamResult[] = [];
  let nextResultId = nextId(db.exam_results);

  for (const enr of enrollments) {
    const studentMarks = db.exam_marks.filter(
      (m) => m.exam_id === examId && m.student_id === enr.student_id
    );
    const computed = computeStudentExamResult(
      enr.student_id,
      examId,
      schoolClassId,
      sectionId,
      studentMarks,
      classSchedules
    );
    buffer.push({
      ...computed,
      id: nextResultId++,
      class_rank: null,
      email_dispatched_at: null,
      updated_at: nowIso,
    });
  }

  const ranked = assignClassRanks(buffer);
  db.exam_results.push(...ranked);
}

// Asynchronous queued job simulation: generates individualized PDF marksheet dispatch logs
function dispatchPublishedMarksheetsJob(examId: number): { dispatchedCount: number } {
  const dispatchedAt = new Date().toISOString();
  let dispatchedCount = 0;

  runTransaction((db) => {
    const exam = db.exams.find((e) => e.id === examId);
    if (!exam) return;
    const examSlug = exam.name.replace(/[^a-zA-Z0-9]+/g, '');
    const results = db.exam_results.filter((r) => r.exam_id === examId);

    for (const result of results) {
      const student = db.students.find((s) => s.id === result.student_id);
      if (!student) continue;
      const links = db.parent_student.filter((ps) => ps.student_id === student.id);
      for (const link of links) {
        const parent = db.users.find((u) => u.id === link.parent_id);
        if (!parent) continue;
        const alreadySent = db.email_dispatch_logs.some(
          (l) =>
            l.exam_id === examId &&
            l.student_id === student.id &&
            l.parent_id === parent.id
        );
        if (!alreadySent) {
          db.email_dispatch_logs.push({
            id: nextId(db.email_dispatch_logs),
            exam_id: examId,
            student_id: student.id,
            parent_id: parent.id,
            parent_email: parent.email,
            student_name: `${student.first_name} ${student.last_name}`,
            pdf_filename: `Marksheet_${student.admission_no}_${examSlug}.pdf`,
            status: 'dispatched',
            dispatched_at: dispatchedAt,
          });
          dispatchedCount++;
        }
      }
      result.email_dispatched_at = dispatchedAt;
    }
  });

  return { dispatchedCount };
}

async function startServer() {
  // Initialize database on boot
  getDb();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const requireAuth = createAuthMiddleware((id) =>
    getDb().users.find((u) => u.id === id)
  );

  // --- AUTH ENDPOINTS ---
  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.is_active);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = createSession(user.id);
    res.json({ token, bootstrap: buildBootstrapPayload(user.id) });
  });

  app.post('/api/auth/demo-switch', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!DEMO_EMAILS.has(email)) {
      res.status(403).json({ error: 'Account is not a configured demo role.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.is_active);
    if (!user) {
      res.status(404).json({ error: 'Demo account not found.' });
      return;
    }
    const token = createSession(user.id);
    res.json({ token, bootstrap: buildBootstrapPayload(user.id) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    revokeSession(req.authToken);
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(buildBootstrapPayload(req.authUser!.id));
  });

  // --- STUDENTS & LIFECYCLE ---
  app.post(
    '/api/students',
    requireAuth,
    requireRole('admin', 'staff'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      if (
        !isNonEmptyString(b.first_name, 80) ||
        !isNonEmptyString(b.last_name, 80) ||
        !isIsoDate(b.dob) ||
        !['male', 'female', 'other'].includes(b.gender) ||
        !Number.isInteger(Number(b.school_class_id)) ||
        !Number.isInteger(Number(b.section_id))
      ) {
        res.status(400).json({ error: 'Please complete all required student admission fields.' });
        return;
      }

      try {
        const created = runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active academic session found.');

          const classId = Number(b.school_class_id);
          const sectionId = Number(b.section_id);
          const sec = db.sections.find(
            (s) => s.id === sectionId && s.school_class_id === classId
          );
          if (!sec) throw new Error('Selected class and section do not match.');

          // Resolve or create Parent
          let parentId = b.existing_parent_id ? Number(b.existing_parent_id) : 0;
          if (parentId > 0) {
            const existingParent = db.users.find(
              (u) => u.id === parentId && u.role === 'parent'
            );
            if (!existingParent) throw new Error('Selected parent account does not exist.');
          } else {
            if (!isNonEmptyString(b.parent_name, 120) || !isNonEmptyString(b.parent_email, 160)) {
              throw new Error('Provide an existing parent or enter new parent name and email.');
            }
            const normalizedEmail = String(b.parent_email).trim().toLowerCase();
            const dup = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
            if (dup) {
              if (dup.role !== 'parent') {
                throw new Error('Email belongs to a non-parent user account.');
              }
              parentId = dup.id;
            } else {
              parentId = nextId(db.users);
              db.users.push({
                id: parentId,
                name: String(b.parent_name).trim(),
                email: normalizedEmail,
                phone: isNonEmptyString(b.parent_phone, 40) ? b.parent_phone.trim() : '+1 (555) 000-0000',
                password_hash: hashPassword('password'),
                role: 'parent',
                avatar: null,
                is_active: true,
                created_at: new Date().toISOString(),
              });
            }
          }

          const studentId = nextId(db.students);
          const admissionNo = `OAK-2026-${String(200 + studentId)}`;
          const student = {
            id: studentId,
            admission_no: admissionNo,
            first_name: String(b.first_name).trim(),
            last_name: String(b.last_name).trim(),
            dob: b.dob,
            gender: b.gender as 'male' | 'female' | 'other',
            blood_group: isNonEmptyString(b.blood_group, 10) ? b.blood_group.trim() : 'O+',
            address: isNonEmptyString(b.address, 240) ? b.address.trim() : 'Oakridge District',
            photo: null,
            status: 'active' as const,
            left_date: null,
            leaving_reason: null,
            tc_number: null,
            created_at: new Date().toISOString(),
          };
          db.students.push(student);

          const rel = ['father', 'mother', 'guardian'].includes(b.relationship)
            ? (b.relationship as 'father' | 'mother' | 'guardian')
            : 'guardian';
          db.parent_student.push({
            id: nextId(db.parent_student),
            parent_id: parentId,
            student_id: studentId,
            relationship: rel,
            is_primary_contact: true,
          });

          const existingInSec = db.student_enrollments.filter(
            (e) =>
              e.academic_session_id === activeSession.id &&
              e.school_class_id === classId &&
              e.section_id === sectionId
          );
          const rollNo = String(existingInSec.length + 1).padStart(2, '0');
          db.student_enrollments.push({
            id: nextId(db.student_enrollments),
            student_id: studentId,
            academic_session_id: activeSession.id,
            school_class_id: classId,
            section_id: sectionId,
            roll_number: rollNo,
            promotion_status: 'studying',
            created_at: new Date().toISOString(),
          });

          return student;
        });

        res.status(201).json({
          student: created,
          bootstrap: buildBootstrapPayload(req.authUser!.id),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Admission failed.' });
      }
    }
  );

  app.patch(
    '/api/students/:id/left',
    requireAuth,
    requireRole('admin', 'staff'),
    (req: AuthenticatedRequest, res) => {
      const studentId = Number(req.params.id);
      const { left_date, leaving_reason, tc_number } = req.body ?? {};
      if (
        !Number.isInteger(studentId) ||
        !isIsoDate(left_date) ||
        !isNonEmptyString(leaving_reason, 300) ||
        !isNonEmptyString(tc_number, 60)
      ) {
        res.status(400).json({
          error: 'Valid left date, transfer certificate number, and leaving reason are required.',
        });
        return;
      }

      try {
        runTransaction((db) => {
          const student = db.students.find((s) => s.id === studentId);
          if (!student) throw new Error('Student record not found.');
          if (student.status === 'left') throw new Error('Student is already marked as left school.');
          student.status = 'left';
          student.left_date = left_date;
          student.leaving_reason = leaving_reason.trim();
          student.tc_number = tc_number.trim();
        });
        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process departure.' });
      }
    }
  );

  // --- DAILY TEACHING LOGS ---
  app.post(
    '/api/teaching-logs',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const classId = Number(b.school_class_id);
      const sectionId = Number(b.section_id);
      const subjectId = Number(b.subject_id);
      if (
        !Number.isInteger(classId) ||
        !Number.isInteger(sectionId) ||
        !Number.isInteger(subjectId) ||
        !isIsoDate(b.teaching_date) ||
        !isNonEmptyString(b.topic_taught, 200) ||
        !isNonEmptyString(b.classwork_summary, 2000)
      ) {
        res.status(400).json({ error: 'All teaching log fields (class, subject, date, topic, summary) are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active session configured.');
          if (req.authUser!.role === 'teacher') {
            const allocated = db.class_subject_teacher.some(
              (a) =>
                a.academic_session_id === activeSession.id &&
                a.teacher_id === req.authUser!.id &&
                a.school_class_id === classId &&
                a.section_id === sectionId &&
                a.subject_id === subjectId
            );
            if (!allocated) {
              throw new Error('You are not allocated to teach this subject for the selected class and section.');
            }
          }

          db.daily_teaching_logs.unshift({
            id: nextId(db.daily_teaching_logs),
            academic_session_id: activeSession.id,
            school_class_id: classId,
            section_id: sectionId,
            subject_id: subjectId,
            teacher_id: req.authUser!.id,
            teaching_date: b.teaching_date,
            topic_taught: String(b.topic_taught).trim(),
            classwork_summary: String(b.classwork_summary).trim(),
            homework_assigned: isNonEmptyString(b.homework_assigned, 1000)
              ? String(b.homework_assigned).trim()
              : null,
            attachment_path: isNonEmptyString(b.attachment_path, 200)
              ? String(b.attachment_path).trim()
              : null,
            created_at: new Date().toISOString(),
          });
        });

        res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save teaching log.' });
      }
    }
  );

  // --- ATTENDANCE ---
  app.post(
    '/api/attendance/bulk',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const classId = Number(b.school_class_id);
      const sectionId = Number(b.section_id);
      const entries = Array.isArray(b.entries) ? b.entries : [];
      if (!Number.isInteger(classId) || !Number.isInteger(sectionId) || !isIsoDate(b.attendance_date) || entries.length === 0) {
        res.status(400).json({ error: 'Valid class, section, date, and attendance entries are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active session.');

          if (req.authUser!.role === 'teacher') {
            const isClassTeacher = db.class_subject_teacher.some(
              (a) =>
                a.academic_session_id === activeSession.id &&
                a.teacher_id === req.authUser!.id &&
                a.school_class_id === classId &&
                a.section_id === sectionId &&
                a.is_class_teacher
            );
            if (!isClassTeacher) {
              throw new Error('Only the designated Class Teacher can mark daily attendance for this section.');
            }
          }

          const validStatuses: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];
          for (const item of entries) {
            const studentId = Number(item.student_id);
            const status = item.status as AttendanceStatus;
            if (!Number.isInteger(studentId) || !validStatuses.includes(status)) {
              throw new Error('Invalid attendance status entry.');
            }
            const existing = db.attendances.find(
              (a) =>
                a.academic_session_id === activeSession.id &&
                a.student_id === studentId &&
                a.attendance_date === b.attendance_date
            );
            if (existing) {
              existing.status = status;
              existing.marked_by = req.authUser!.id;
            } else {
              db.attendances.push({
                id: nextId(db.attendances),
                academic_session_id: activeSession.id,
                student_id: studentId,
                school_class_id: classId,
                section_id: sectionId,
                attendance_date: b.attendance_date,
                status,
                marked_by: req.authUser!.id,
              });
            }
          }
        });
        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save attendance.' });
      }
    }
  );

  // --- EXAMS, SCHEDULES, MARKS ENTRY, SUBMISSION & PRINCIPAL APPROVAL ---
  app.post(
    '/api/exams',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      if (!isNonEmptyString(b.name, 140) || !isIsoDate(b.start_date) || !isIsoDate(b.end_date)) {
        res.status(400).json({ error: 'Exam name, start date, and end date are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active session.');
          const examId = nextId(db.exams);
          db.exams.push({
            id: examId,
            academic_session_id: activeSession.id,
            name: String(b.name).trim(),
            start_date: b.start_date,
            end_date: b.end_date,
            result_status: 'draft',
            approved_by: null,
            approved_at: null,
            created_at: new Date().toISOString(),
          });

          // Automatically scaffold schedules for active classes if requested
          if (b.auto_schedule !== false) {
            const activePairs = new Map<string, { school_class_id: number; section_id: number }>();
            for (const a of db.class_subject_teacher) {
              if (a.academic_session_id === activeSession.id) {
                activePairs.set(`${a.school_class_id}-${a.section_id}`, {
                  school_class_id: a.school_class_id,
                  section_id: a.section_id,
                });
              }
            }
            const baseDate = new Date(`${b.start_date}T00:00:00Z`);
            for (const pair of activePairs.values()) {
              db.subjects.forEach((subj, idx) => {
                const d = new Date(baseDate);
                d.setUTCDate(d.getUTCDate() + idx);
                const cls = db.school_classes.find((c) => c.id === pair.school_class_id);
                const sec = db.sections.find((s) => s.id === pair.section_id);
                db.exam_schedules.push({
                  id: nextId(db.exam_schedules),
                  exam_id: examId,
                  school_class_id: pair.school_class_id,
                  section_id: pair.section_id,
                  subject_id: subj.id,
                  exam_date: d.toISOString().slice(0, 10),
                  start_time: '09:00',
                  end_time: '11:30',
                  room_no: `Hall ${cls?.numeric_level ?? ''}${sec?.name ?? ''}`,
                  max_marks: Number(b.max_marks) > 0 ? Number(b.max_marks) : 100,
                  pass_marks: Number(b.pass_marks) > 0 ? Number(b.pass_marks) : 35,
                });
              });
            }
          }
        });
        res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create exam.' });
      }
    }
  );

  app.post(
    '/api/exams/:examId/marks/bulk',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.examId);
      const scheduleId = Number(req.body?.exam_schedule_id);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (!Number.isInteger(examId) || !Number.isInteger(scheduleId) || entries.length === 0) {
        res.status(400).json({ error: 'Exam, schedule, and marks entries are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const exam = db.exams.find((e) => e.id === examId);
          if (!exam) throw new Error('Examination not found.');
          if (exam.result_status === 'published') {
            throw new Error('This examination is already published and locked from edits.');
          }

          const schedule = db.exam_schedules.find(
            (s) => s.id === scheduleId && s.exam_id === examId
          );
          if (!schedule) throw new Error('Exam schedule not found.');

          if (req.authUser!.role === 'teacher') {
            const canEnter = db.class_subject_teacher.some(
              (a) =>
                a.academic_session_id === exam.academic_session_id &&
                a.teacher_id === req.authUser!.id &&
                a.school_class_id === schedule.school_class_id &&
                a.section_id === schedule.section_id &&
                (a.subject_id === schedule.subject_id || a.is_class_teacher)
            );
            if (!canEnter) {
              throw new Error('You do not have permission to enter marks for this class and subject.');
            }
          }

          const nowIso = new Date().toISOString();
          for (const row of entries) {
            const studentId = Number(row.student_id);
            const isAbsent = Boolean(row.is_absent);
            const rawMarks = Number(row.marks_obtained ?? 0);
            const check = validateMarkEntry(
              rawMarks,
              schedule.max_marks,
              isAbsent,
              exam.result_status
            );
            if (!check.valid) {
              throw new Error(check.error);
            }

            const grade = calculateGrade(
              check.normalizedMarks,
              schedule.max_marks,
              isAbsent
            ).grade;
            const remarks = isNonEmptyString(row.teacher_remarks, 200)
              ? String(row.teacher_remarks).trim()
              : null;

            const existing = db.exam_marks.find(
              (m) =>
                m.exam_id === examId &&
                m.exam_schedule_id === scheduleId &&
                m.student_id === studentId
            );
            if (existing) {
              existing.marks_obtained = check.normalizedMarks;
              existing.is_absent = isAbsent;
              existing.grade = grade;
              existing.teacher_remarks = remarks;
              existing.entered_by = req.authUser!.id;
              existing.updated_at = nowIso;
            } else {
              db.exam_marks.push({
                id: nextId(db.exam_marks),
                exam_id: examId,
                exam_schedule_id: scheduleId,
                student_id: studentId,
                subject_id: schedule.subject_id,
                marks_obtained: check.normalizedMarks,
                is_absent: isAbsent,
                grade,
                teacher_remarks: remarks,
                entered_by: req.authUser!.id,
                updated_at: nowIso,
              });
            }
          }

          recalculateExamResultsForClass(
            db,
            examId,
            schedule.school_class_id,
            schedule.section_id
          );
        });

        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save marks.' });
      }
    }
  );

  app.post(
    '/api/exams/:examId/submit-class',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.examId);
      const classId = Number(req.body?.school_class_id);
      const sectionId = Number(req.body?.section_id);
      if (!Number.isInteger(examId) || !Number.isInteger(classId) || !Number.isInteger(sectionId)) {
        res.status(400).json({ error: 'Valid exam, class, and section are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const exam = db.exams.find((e) => e.id === examId);
          if (!exam) throw new Error('Exam not found.');
          if (exam.result_status === 'published') {
            throw new Error('Exam results are already published.');
          }
          if (req.authUser!.role === 'teacher') {
            const isClassTeacher = db.class_subject_teacher.some(
              (a) =>
                a.academic_session_id === exam.academic_session_id &&
                a.teacher_id === req.authUser!.id &&
                a.school_class_id === classId &&
                a.section_id === sectionId &&
                a.is_class_teacher
            );
            if (!isClassTeacher) {
              throw new Error('Only the Class Teacher can submit consolidated class results to the Principal.');
            }
          }

          recalculateExamResultsForClass(db, examId, classId, sectionId);
          exam.result_status = 'submitted_for_approval';
        });

        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit results.' });
      }
    }
  );

  app.post(
    '/api/exams/:examId/approve',
    requireAuth,
    requireRole('principal', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const examId = Number(req.params.examId);
      if (!Number.isInteger(examId)) {
        res.status(400).json({ error: 'Invalid exam ID.' });
        return;
      }

      try {
        runTransaction((db) => {
          const exam = db.exams.find((e) => e.id === examId);
          if (!exam) throw new Error('Exam not found.');
          if (exam.result_status === 'published') {
            throw new Error('This exam has already been approved and published.');
          }

          // Recompute all scheduled class-section results before locking
          const pairs = new Map<string, { school_class_id: number; section_id: number }>();
          for (const sc of db.exam_schedules) {
            if (sc.exam_id === examId) {
              pairs.set(`${sc.school_class_id}-${sc.section_id}`, {
                school_class_id: sc.school_class_id,
                section_id: sc.section_id,
              });
            }
          }
          for (const p of pairs.values()) {
            recalculateExamResultsForClass(db, examId, p.school_class_id, p.section_id);
          }

          exam.result_status = 'published';
          exam.approved_by = req.authUser!.id;
          exam.approved_at = new Date().toISOString();
        });

        const dispatchSummary = dispatchPublishedMarksheetsJob(examId);

        res.json({
          dispatchedCount: dispatchSummary.dispatchedCount,
          bootstrap: buildBootstrapPayload(req.authUser!.id),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Approval failed.' });
      }
    }
  );

  // --- PROMOTION WIZARD ---
  app.get(
    '/api/promotions/preview',
    requireAuth,
    requireRole('admin', 'principal'),
    (req: AuthenticatedRequest, res) => {
      const sourceSessionId = Number(req.query.source_session_id);
      const classId = Number(req.query.school_class_id);
      const sectionId = Number(req.query.section_id);
      if (!sourceSessionId || !classId || !sectionId) {
        res.status(400).json({ error: 'Source session, class, and section are required.' });
        return;
      }

      const db = getDb();
      const enrollments = db.student_enrollments.filter(
        (e) =>
          e.academic_session_id === sourceSessionId &&
          e.school_class_id === classId &&
          e.section_id === sectionId
      );
      const sessionExams = db.exams.filter((ex) => ex.academic_session_id === sourceSessionId);
      const finalExam = sessionExams[sessionExams.length - 1];
      const finalResults = finalExam
        ? db.exam_results.filter((r) => r.exam_id === finalExam.id)
        : [];

      const candidates = buildPromotionRecommendations(
        enrollments,
        db.students,
        finalResults,
        db.attendances,
        db.school_classes
      );

      res.json({ candidates, examName: finalExam?.name ?? null });
    }
  );

  app.post(
    '/api/promotions/execute',
    requireAuth,
    requireRole('admin', 'principal'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const sourceSessionId = Number(b.source_session_id);
      const targetSessionId = Number(b.target_session_id);
      const decisions = Array.isArray(b.decisions) ? b.decisions : [];

      if (
        !Number.isInteger(sourceSessionId) ||
        !Number.isInteger(targetSessionId) ||
        sourceSessionId === targetSessionId ||
        decisions.length === 0
      ) {
        res.status(400).json({
          error: 'Distinct source and target sessions plus at least one student promotion decision are required.',
        });
        return;
      }

      try {
        const summary = runTransaction((db) => {
          const targetSession = db.academic_sessions.find((s) => s.id === targetSessionId);
          if (!targetSession) throw new Error('Target academic session does not exist.');

          let promoted = 0;
          let graduated = 0;
          let retained = 0;

          for (const dec of decisions) {
            const studentId = Number(dec.student_id);
            const enrollmentId = Number(dec.enrollment_id);
            const action = dec.action as PromotionAction;

            const student = db.students.find((s) => s.id === studentId);
            const sourceEnrollment = db.student_enrollments.find(
              (e) => e.id === enrollmentId && e.student_id === studentId && e.academic_session_id === sourceSessionId
            );
            if (!student || !sourceEnrollment) continue;

            if (action === 'graduate') {
              sourceEnrollment.promotion_status = 'graduated';
              student.status = 'graduated';
              graduated++;
            } else if (action === 'promote' || action === 'retain') {
              const targetClassId =
                action === 'retain'
                  ? sourceEnrollment.school_class_id
                  : Number(dec.target_class_id);
              const targetSectionName = dec.target_section_name === 'B' ? 'B' : 'A';
              const targetSection =
                db.sections.find(
                  (s) => s.school_class_id === targetClassId && s.name === targetSectionName
                ) ?? db.sections.find((s) => s.school_class_id === targetClassId);

              if (!targetSection) {
                throw new Error(`No section found for target class ID ${targetClassId}.`);
              }

              sourceEnrollment.promotion_status =
                action === 'promote' ? 'promoted' : 'detained';

              const alreadyEnrolled = db.student_enrollments.some(
                (e) =>
                  e.student_id === studentId &&
                  e.academic_session_id === targetSessionId
              );
              if (!alreadyEnrolled) {
                const countInTarget = db.student_enrollments.filter(
                  (e) =>
                    e.academic_session_id === targetSessionId &&
                    e.school_class_id === targetClassId &&
                    e.section_id === targetSection.id
                ).length;
                db.student_enrollments.push({
                  id: nextId(db.student_enrollments),
                  student_id: studentId,
                  academic_session_id: targetSessionId,
                  school_class_id: targetClassId,
                  section_id: targetSection.id,
                  roll_number: String(countInTarget + 1).padStart(2, '0'),
                  promotion_status: 'studying',
                  created_at: new Date().toISOString(),
                });
              }

              if (action === 'promote') promoted++;
              else retained++;
            }
          }

          return { promoted, graduated, retained };
        });

        res.json({
          summary,
          bootstrap: buildBootstrapPayload(req.authUser!.id),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Promotion failed.' });
      }
    }
  );

  // --- LEAVE REQUESTS ---
  app.post(
    '/api/leave-requests',
    requireAuth,
    requireRole('parent'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const studentId = Number(b.student_id);
      if (
        !Number.isInteger(studentId) ||
        !isIsoDate(b.from_date) ||
        !isIsoDate(b.to_date) ||
        !isNonEmptyString(b.reason, 500)
      ) {
        res.status(400).json({ error: 'Student, valid date range, and reason are required.' });
        return;
      }
      if (b.to_date < b.from_date) {
        res.status(400).json({ error: 'End date cannot be earlier than start date.' });
        return;
      }

      try {
        runTransaction((db) => {
          if (!parentOwnsStudent(req.authUser!.id, studentId, db.parent_student)) {
            throw new Error('You may only submit leave requests for your linked children.');
          }
          db.leave_requests.unshift({
            id: nextId(db.leave_requests),
            student_id: studentId,
            parent_id: req.authUser!.id,
            from_date: b.from_date,
            to_date: b.to_date,
            reason: String(b.reason).trim(),
            status: 'pending',
            reviewed_by: null,
            created_at: new Date().toISOString(),
          });
        });
        res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit leave request.' });
      }
    }
  );

  app.patch(
    '/api/leave-requests/:id/review',
    requireAuth,
    requireRole('admin', 'principal', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const status = req.body?.status;
      if (!Number.isInteger(id) || !['approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }

      try {
        runTransaction((db) => {
          const reqItem = db.leave_requests.find((lr) => lr.id === id);
          if (!reqItem) throw new Error('Leave request not found.');
          reqItem.status = status;
          reqItem.reviewed_by = req.authUser!.id;
        });
        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to review leave request.' });
      }
    }
  );

  // --- FEES & RECEIPTS ---
  app.post(
    '/api/fee-invoices',
    requireAuth,
    requireRole('admin', 'staff'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const studentId = Number(b.student_id);
      const amount = Number(b.amount);
      if (
        !Number.isInteger(studentId) ||
        !isNonEmptyString(b.title, 160) ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !isIsoDate(b.due_date)
      ) {
        res.status(400).json({ error: 'Student, title, positive amount, and due date are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active session.');
          db.fee_invoices.unshift({
            id: nextId(db.fee_invoices),
            student_id: studentId,
            academic_session_id: activeSession.id,
            title: String(b.title).trim(),
            amount: Math.round(amount * 100) / 100,
            due_date: b.due_date,
            status: 'unpaid',
            paid_at: null,
            receipt_no: null,
          });
        });
        res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create invoice.' });
      }
    }
  );

  app.patch(
    '/api/fee-invoices/:id/pay',
    requireAuth,
    requireRole('admin', 'staff'),
    (req: AuthenticatedRequest, res) => {
      const invoiceId = Number(req.params.id);
      if (!Number.isInteger(invoiceId)) {
        res.status(400).json({ error: 'Invalid invoice ID.' });
        return;
      }

      try {
        runTransaction((db) => {
          const inv = db.fee_invoices.find((f) => f.id === invoiceId);
          if (!inv) throw new Error('Invoice not found.');
          if (inv.status === 'paid') throw new Error('Invoice is already paid.');
          inv.status = 'paid';
          inv.paid_at = new Date().toISOString();
          inv.receipt_no = `RCP-2026-${1200 + inv.id}`;
        });
        res.json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to mark paid.' });
      }
    }
  );

  // --- NOTICES ---
  app.post(
    '/api/notices',
    requireAuth,
    requireRole('admin', 'principal', 'staff', 'teacher'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const validAudiences: NoticeAudience[] = ['all', 'teachers', 'parents', 'staff'];
      if (
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.content, 2000) ||
        !validAudiences.includes(b.target_audience)
      ) {
        res.status(400).json({ error: 'Notice title, content, and target audience are required.' });
        return;
      }

      runTransaction((db) => {
        db.notices.unshift({
          id: nextId(db.notices),
          title: String(b.title).trim(),
          content: String(b.content).trim(),
          target_audience: b.target_audience,
          school_class_id: b.school_class_id ? Number(b.school_class_id) : null,
          published_by: req.authUser!.id,
          published_at: new Date().toISOString(),
        });
      });

      res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
    }
  );

  // --- ACADEMIC SETUP: SESSIONS & ALLOCATIONS ---
  app.post(
    '/api/sessions',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      if (!isNonEmptyString(b.name, 40) || !isIsoDate(b.start_date) || !isIsoDate(b.end_date)) {
        res.status(400).json({ error: 'Session name, start date, and end date are required.' });
        return;
      }

      runTransaction((db) => {
        if (b.is_active) {
          db.academic_sessions.forEach((s) => {
            s.is_active = false;
          });
        }
        db.academic_sessions.push({
          id: nextId(db.academic_sessions),
          name: String(b.name).trim(),
          start_date: b.start_date,
          end_date: b.end_date,
          is_active: Boolean(b.is_active),
          created_at: new Date().toISOString(),
        });
      });

      res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
    }
  );

  app.post(
    '/api/allocations',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body ?? {};
      const classId = Number(b.school_class_id);
      const sectionId = Number(b.section_id);
      const subjectId = Number(b.subject_id);
      const teacherId = Number(b.teacher_id);
      const isClassTeacher = Boolean(b.is_class_teacher);

      if (!classId || !sectionId || !subjectId || !teacherId) {
        res.status(400).json({ error: 'Class, section, subject, and teacher are required.' });
        return;
      }

      try {
        runTransaction((db) => {
          const activeSession = db.academic_sessions.find((s) => s.is_active);
          if (!activeSession) throw new Error('No active session.');

          if (isClassTeacher) {
            db.class_subject_teacher.forEach((a) => {
              if (
                a.academic_session_id === activeSession.id &&
                a.school_class_id === classId &&
                a.section_id === sectionId
              ) {
                a.is_class_teacher = false;
              }
            });
          }

          const existing = db.class_subject_teacher.find(
            (a) =>
              a.academic_session_id === activeSession.id &&
              a.school_class_id === classId &&
              a.section_id === sectionId &&
              a.subject_id === subjectId
          );

          if (existing) {
            existing.teacher_id = teacherId;
            existing.is_class_teacher = isClassTeacher;
          } else {
            db.class_subject_teacher.push({
              id: nextId(db.class_subject_teacher),
              academic_session_id: activeSession.id,
              school_class_id: classId,
              section_id: sectionId,
              subject_id: subjectId,
              teacher_id: teacherId,
              is_class_teacher: isClassTeacher,
            });
          }
        });

        res.status(201).json({ bootstrap: buildBootstrapPayload(req.authUser!.id) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Allocation failed.' });
      }
    }
  );

  // --- VITE / STATIC FRONTEND SERVING ---
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Oakridge Academic ERP server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
