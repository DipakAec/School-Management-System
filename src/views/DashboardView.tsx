import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  ClipboardCheck,
  CreditCard,
  Download,
  FileCheck2,
  GraduationCap,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type {
  Exam,
  ExamResult,
  PortalBootstrapPayload,
  Student,
} from '../domain/types';
import {
  computeAttendanceSummary,
  formatCurrency,
  formatDate,
} from '../domain/academicRules';
import type { NavPageId } from '../components/AppShell';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { MarksheetModal } from '../components/MarksheetModal';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface DashboardViewProps {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onSelectChild: (studentId: number) => void;
  onNavigate: (page: NavPageId) => void;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

export function DashboardView({
  data,
  activeChildId,
  onSelectChild,
  onNavigate,
  onRefresh,
}: DashboardViewProps) {
  const { currentUser, activeSession } = data;
  const { notify } = useToast();

  // Parent quick-leave modal & marksheet preview
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveFrom, setLeaveFrom] = useState('2026-12-09');
  const [leaveTo, setLeaveTo] = useState('2026-12-10');
  const [leaveReason, setLeaveReason] = useState('');
  const [busyLeave, setBusyLeave] = useState(false);

  const [previewMarksheet, setPreviewMarksheet] = useState<{
    student: Student;
    exam: Exam;
    result: ExamResult;
  } | null>(null);

  const activeStudents = useMemo(
    () => data.students.filter((s) => s.status === 'active'),
    [data.students]
  );

  const todayIso = useMemo(() => {
    // Use latest date present in teaching logs so demo always feels live
    const sorted = [...data.daily_teaching_logs].sort((a, b) =>
      b.teaching_date.localeCompare(a.teaching_date)
    );
    return sorted[0]?.teaching_date ?? '2026-11-29';
  }, [data.daily_teaching_logs]);

  // --- PARENT PORTAL DASHBOARD ---
  if (currentUser.role === 'parent') {
    const activeChildren = activeStudents;
    const child =
      activeChildren.find((c) => c.id === activeChildId) ?? activeChildren[0];
    const childEnrollment = child
      ? data.student_enrollments.find(
          (e) => e.student_id === child.id && e.academic_session_id === activeSession.id
        )
      : undefined;
    const childClass = data.school_classes.find(
      (c) => c.id === childEnrollment?.school_class_id
    );
    const childSection = data.sections.find(
      (s) => s.id === childEnrollment?.section_id
    );

    const childAttendance = child
      ? computeAttendanceSummary(
          data.attendances.filter(
            (a) => a.student_id === child.id && a.academic_session_id === activeSession.id
          )
        )
      : { total: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: 100 };

    const childDiary = childEnrollment
      ? data.daily_teaching_logs
          .filter(
            (l) =>
              l.school_class_id === childEnrollment.school_class_id &&
              l.section_id === childEnrollment.section_id
          )
          .sort((a, b) => b.teaching_date.localeCompare(a.teaching_date))
          .slice(0, 4)
      : [];

    const childResults = child
      ? data.exam_results.filter((r) => r.student_id === child.id)
      : [];

    const latestParentExam = data.exams[data.exams.length - 1];
    const childSchedules = childEnrollment && latestParentExam
      ? data.exam_schedules
          .filter(
            (sc) =>
              sc.exam_id === latestParentExam.id &&
              sc.school_class_id === childEnrollment.school_class_id &&
              sc.section_id === childEnrollment.section_id
          )
          .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
      : [];

    const childInvoices = child
      ? data.fee_invoices.filter((f) => f.student_id === child.id)
      : [];
    const unpaidTotal = childInvoices
      .filter((f) => f.status !== 'paid')
      .reduce((sum, f) => sum + f.amount, 0);

    const handleLeaveSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!child) return;
      setBusyLeave(true);
      try {
        const res = await api.submitLeaveRequest({
          student_id: child.id,
          from_date: leaveFrom,
          to_date: leaveTo,
          reason: leaveReason,
        });
        onRefresh(res.bootstrap);
        setLeaveModalOpen(false);
        setLeaveReason('');
        notify('Leave request submitted', 'success', `Sent to ${childClass?.name}-${childSection?.name} Class Teacher.`);
      } catch (err) {
        notify('Could not submit leave request', 'error', err instanceof Error ? err.message : undefined);
      } finally {
        setBusyLeave(false);
      }
    };

    return (
      <div className="space-y-6">
        {/* Hero with Prominent Active Child Switcher */}
        <section className="bg-white border border-slate-200/80 rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Family Academic Portal · Session {activeSession.name}
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                Welcome back, {currentUser.name}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Switch between your children below to view daily classwork, exam schedules,
                official marksheets, attendance, and fee invoices.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setLeaveModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Submit Leave Request
              </button>
            </div>
          </div>

          {/* Interactive Child Switcher Tabs */}
          <div className="mt-5 pt-5 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-2.5">
              Active Child ({activeChildren.length} linked students)
            </p>
            <div
              role="tablist"
              aria-label="Linked children"
              className="flex flex-wrap items-center gap-2"
            >
              {activeChildren.map((st) => {
                const enr = data.student_enrollments.find(
                  (e) => e.student_id === st.id && e.academic_session_id === activeSession.id
                );
                const cls = data.school_classes.find((c) => c.id === enr?.school_class_id);
                const sec = data.sections.find((s) => s.id === enr?.section_id);
                const selected = st.id === child?.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => onSelectChild(st.id)}
                    className={`px-4 py-2.5 rounded-lg border text-left transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <p className="text-sm font-semibold leading-tight">
                      {st.first_name} {st.last_name}
                    </p>
                    <p
                      className={`text-xs font-mono mt-0.5 ${
                        selected ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      {cls?.name ?? 'Class'}-{sec?.name ?? 'A'} · Roll {enr?.roll_number ?? '—'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Child KPI Row */}
        {child && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Attendance Rate</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {childAttendance.percentage.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {childAttendance.present} present · {childAttendance.absent} absent ({childAttendance.total} days)
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Latest Published Result</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {childResults[0] ? `${childResults[0].percentage.toFixed(1)}%` : 'Pending'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {childResults[0]
                  ? `Grade ${childResults[0].overall_grade} · Class Rank #${childResults[0].class_rank ?? '—'}`
                  : 'Awaiting Principal publication'}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Class Diary Entries</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {childDiary.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Recent logs for {childClass?.name}-{childSection?.name}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Outstanding Fees</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                {formatCurrency(unpaidTotal)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {childInvoices.filter((f) => f.status !== 'paid').length} invoice(s) due
              </p>
            </div>
          </div>
        )}

        {/* Two-column Parent Body: Recent Class Diary + Report Cards & Upcoming Exams */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Recent Class Diary — {child?.first_name} ({childClass?.name}-{childSection?.name})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daily topics taught and homework assigned by subject teachers
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('teaching-logs')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap"
              >
                Full Diary
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {childDiary.map((log) => {
                const subj = data.subjects.find((s) => s.id === log.subject_id);
                const teacher = data.users.find((u) => u.id === log.teacher_id);
                return (
                  <div key={log.id} className="px-6 py-4">
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                      <span className="font-semibold text-indigo-700">{subj?.name}</span>
                      <span>
                        {teacher?.name} · {formatDate(log.teaching_date)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1">
                      {log.topic_taught}
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {log.classwork_summary}
                    </p>
                    {log.homework_assigned && (
                      <p className="text-xs text-slate-700 mt-2 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
                        <span className="font-semibold text-slate-900">Homework: </span>
                        {log.homework_assigned}
                      </p>
                    )}
                  </div>
                );
              })}
              {childDiary.length === 0 && (
                <p className="px-6 py-8 text-sm text-slate-500 text-center">
                  No teaching logs recorded yet for this class.
                </p>
              )}
            </div>
          </section>

          <div className="lg:col-span-5 space-y-6">
            {/* Published Report Cards */}
            <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Published Report Cards
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('exams')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
                >
                  All Exams
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {childResults.map((res) => {
                  const exam = data.exams.find((e) => e.id === res.exam_id);
                  if (!exam || !child) return null;
                  return (
                    <div
                      key={res.id}
                      className="px-6 py-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {exam.name}
                        </p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                          {res.percentage.toFixed(1)}% · Grade {res.overall_grade} · Rank{' '}
                          {res.class_rank ? `#${res.class_rank}` : '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewMarksheet({ student: child, exam, result: res })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100/70 transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF Marksheet
                      </button>
                    </div>
                  );
                })}
                {childResults.length === 0 && (
                  <p className="px-6 py-6 text-xs text-slate-500 text-center">
                    No published report cards available for {child?.first_name} yet.
                  </p>
                )}
              </div>
            </section>

            {/* Upcoming Exam Schedule */}
            <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80">
                <h2 className="text-base font-semibold text-slate-900">
                  Examination Schedule
                </h2>
                {latestParentExam && (
                  <p className="text-xs text-slate-500 mt-0.5">{latestParentExam.name}</p>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {childSchedules.map((sc) => {
                  const subj = data.subjects.find((s) => s.id === sc.subject_id);
                  return (
                    <div
                      key={sc.id}
                      className="px-6 py-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{subj?.name}</p>
                        <p className="text-slate-500 mt-0.5">
                          {sc.start_time}–{sc.end_time} · {sc.room_no}
                        </p>
                      </div>
                      <span className="font-mono text-slate-600 whitespace-nowrap">
                        {formatDate(sc.exam_date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Parent Leave Request Modal */}
        <Modal
          open={leaveModalOpen}
          onClose={() => setLeaveModalOpen(false)}
          title="Submit Student Leave Request"
          subtitle={child ? `For ${child.first_name} ${child.last_name} (${childClass?.name}-${childSection?.name})` : undefined}
        >
          <form onSubmit={handleLeaveSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dash-leave-from" className="block text-xs font-semibold text-slate-700 mb-1">
                  From Date
                </label>
                <input
                  id="dash-leave-from"
                  type="date"
                  required
                  value={leaveFrom}
                  onChange={(e) => setLeaveFrom(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="dash-leave-to" className="block text-xs font-semibold text-slate-700 mb-1">
                  To Date
                </label>
                <input
                  id="dash-leave-to"
                  type="date"
                  required
                  value={leaveTo}
                  onChange={(e) => setLeaveTo(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="dash-leave-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Absence
              </label>
              <textarea
                id="dash-leave-reason"
                required
                rows={3}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Describe medical appointment, family event, or illness…"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLeaveModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyLeave}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {busyLeave ? 'Submitting…' : 'Submit Leave Request'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Official Marksheet Preview Modal */}
        {previewMarksheet && (
          <MarksheetModal
            open={true}
            onClose={() => setPreviewMarksheet(null)}
            student={previewMarksheet.student}
            enrollment={data.student_enrollments.find(
              (e) =>
                e.student_id === previewMarksheet.student.id &&
                e.academic_session_id === previewMarksheet.exam.academic_session_id
            )}
            schoolClass={data.school_classes.find(
              (c) => c.id === previewMarksheet.result.school_class_id
            )}
            section={data.sections.find(
              (s) => s.id === previewMarksheet.result.section_id
            )}
            session={data.academic_sessions.find(
              (s) => s.id === previewMarksheet.exam.academic_session_id
            )}
            exam={previewMarksheet.exam}
            result={previewMarksheet.result}
            marks={data.exam_marks.filter(
              (m) =>
                m.exam_id === previewMarksheet.exam.id &&
                m.student_id === previewMarksheet.student.id
            )}
            schedules={data.exam_schedules.filter(
              (sc) =>
                sc.exam_id === previewMarksheet.exam.id &&
                sc.school_class_id === previewMarksheet.result.school_class_id &&
                sc.section_id === previewMarksheet.result.section_id
            )}
            subjects={data.subjects}
            attendancePercentage={childAttendance.percentage}
            principalName={
              data.users.find((u) => u.role === 'principal')?.name ?? 'Dr. Margaret Sterling'
            }
            classTeacherName={
              data.users.find(
                (u) =>
                  u.id ===
                  data.class_subject_teacher.find(
                    (a) =>
                      a.school_class_id === previewMarksheet.result.school_class_id &&
                      a.section_id === previewMarksheet.result.section_id &&
                      a.is_class_teacher
                  )?.teacher_id
              )?.name ?? 'Class Teacher'
            }
          />
        )}
      </div>
    );
  }

  // --- TEACHER & CLASS TEACHER DASHBOARD ---
  if (currentUser.role === 'teacher') {
    const myAllocations = data.class_subject_teacher.filter(
      (a) => a.academic_session_id === activeSession.id && a.teacher_id === currentUser.id
    );
    const classTeacherAlloc = myAllocations.find((a) => a.is_class_teacher);
    const myClass = classTeacherAlloc
      ? data.school_classes.find((c) => c.id === classTeacherAlloc.school_class_id)
      : null;
    const mySection = classTeacherAlloc
      ? data.sections.find((s) => s.id === classTeacherAlloc.section_id)
      : null;

    const myClassStudentIds = new Set(
      classTeacherAlloc
        ? data.student_enrollments
            .filter(
              (e) =>
                e.academic_session_id === activeSession.id &&
                e.school_class_id === classTeacherAlloc.school_class_id &&
                e.section_id === classTeacherAlloc.section_id
            )
            .map((e) => e.student_id)
        : []
    );

    const myClassTodayLogs = classTeacherAlloc
      ? data.daily_teaching_logs.filter(
          (l) =>
            l.school_class_id === classTeacherAlloc.school_class_id &&
            l.section_id === classTeacherAlloc.section_id &&
            l.teaching_date === todayIso
        )
      : [];

    const pendingLeaves = data.leave_requests.filter(
      (lr) => lr.status === 'pending' && myClassStudentIds.has(lr.student_id)
    );

    const myClassAttendance = classTeacherAlloc
      ? computeAttendanceSummary(
          data.attendances.filter(
            (a) =>
              a.academic_session_id === activeSession.id &&
              a.school_class_id === classTeacherAlloc.school_class_id &&
              a.section_id === classTeacherAlloc.section_id &&
              a.attendance_date === todayIso
          )
        )
      : null;

    const handleQuickReview = async (id: number, status: 'approved' | 'rejected') => {
      try {
        const res = await api.reviewLeaveRequest(id, status);
        onRefresh(res.bootstrap);
        notify(`Leave request ${status}`, 'success');
      } catch (err) {
        notify('Review failed', 'error', err instanceof Error ? err.message : undefined);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Faculty Workspace · Session {activeSession.name}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
              {classTeacherAlloc
                ? `My Class Overview — ${myClass?.name}-${mySection?.name}`
                : `Faculty Dashboard — ${currentUser.name}`}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('teaching-logs')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              Log Daily Teaching
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exams')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              Marks Grid
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Assigned Classes</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {myAllocations.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Subject allocations this session
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              {classTeacherAlloc ? `${myClass?.name}-${mySection?.name} Attendance` : 'Teaching Logs Posted'}
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {myClassAttendance
                ? `${myClassAttendance.percentage.toFixed(1)}%`
                : data.daily_teaching_logs.filter((l) => l.teacher_id === currentUser.id).length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {myClassAttendance
                ? `Latest register (${formatDate(todayIso)})`
                : 'Entries recorded this term'}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Pending Leave Requests</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {pendingLeaves.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {classTeacherAlloc ? 'Awaiting Class Teacher review' : 'Supervised by Class Teachers'}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Active Exams</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {data.exams.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {data.exams.filter((e) => e.result_status !== 'published').length} open for marks entry
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Class Teacher Hub: All Subject Logs Today */}
          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {classTeacherAlloc
                    ? `All Subject Logs for ${myClass?.name}-${mySection?.name} (${formatDate(todayIso)})`
                    : 'My Recent Teaching Logs'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {classTeacherAlloc
                    ? 'Supervise daily classwork & homework posted by all subject teachers'
                    : 'Your latest logged topics and homework assignments'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('teaching-logs')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
              >
                View All
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {(classTeacherAlloc
                ? myClassTodayLogs
                : data.daily_teaching_logs
                    .filter((l) => l.teacher_id === currentUser.id)
                    .slice(0, 5)
              ).map((log) => {
                const subj = data.subjects.find((s) => s.id === log.subject_id);
                const teacher = data.users.find((u) => u.id === log.teacher_id);
                const cls = data.school_classes.find((c) => c.id === log.school_class_id);
                const sec = data.sections.find((s) => s.id === log.section_id);
                return (
                  <div key={log.id} className="px-6 py-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-indigo-700">
                        {subj?.name} · {cls?.name}-{sec?.name}
                      </span>
                      <span>{teacher?.name}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1">
                      {log.topic_taught}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{log.classwork_summary}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pending Leave Requests / Allocations */}
          <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {classTeacherAlloc ? 'Pending Student Leave Requests' : 'My Subject Allocations'}
              </h2>
              {classTeacherAlloc && (
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
                >
                  Mark Attendance
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100">
              {classTeacherAlloc ? (
                pendingLeaves.length > 0 ? (
                  pendingLeaves.map((lr) => {
                    const st = data.students.find((s) => s.id === lr.student_id);
                    return (
                      <div key={lr.id} className="px-6 py-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">
                            {st?.first_name} {st?.last_name}
                          </span>
                          <span className="font-mono text-slate-500">
                            {formatDate(lr.from_date)} → {formatDate(lr.to_date)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{lr.reason}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleQuickReview(lr.id, 'approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickReview(lr.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="px-6 py-8 text-xs text-slate-500 text-center">
                    All student leave requests for {myClass?.name}-{mySection?.name} have been reviewed.
                  </p>
                )
              ) : (
                myAllocations.map((a) => {
                  const cls = data.school_classes.find((c) => c.id === a.school_class_id);
                  const sec = data.sections.find((s) => s.id === a.section_id);
                  const subj = data.subjects.find((s) => s.id === a.subject_id);
                  return (
                    <div
                      key={a.id}
                      className="px-6 py-3.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-900">{subj?.name}</span>
                      <span className="font-mono text-slate-500">
                        {cls?.name}-{sec?.name} · Room {sec?.room_number}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // --- ADMIN / PRINCIPAL / STAFF OVERVIEW ---
  const totalFeeBilled = data.fee_invoices.reduce((sum, f) => sum + f.amount, 0);
  const totalFeePaid = data.fee_invoices
    .filter((f) => f.status === 'paid')
    .reduce((sum, f) => sum + f.amount, 0);
  const feeRate = totalFeeBilled > 0 ? Math.round((totalFeePaid / totalFeeBilled) * 100) : 100;

  const overallAttendance = computeAttendanceSummary(
    data.attendances.filter((a) => a.academic_session_id === activeSession.id)
  );

  const pendingExam = data.exams.find(
    (e) => e.result_status === 'submitted_for_approval'
  );

  const latestExam = pendingExam ?? data.exams[data.exams.length - 1];
  const latestExamResults = latestExam
    ? data.exam_results.filter((r) => r.exam_id === latestExam.id)
    : [];
  const overallPassRate =
    latestExamResults.length > 0
      ? Math.round(
          (latestExamResults.filter((r) => r.result_status === 'pass').length /
            latestExamResults.length) *
            1000
        ) / 10
      : 0;

  // Class performance table for Admin/Principal
  const classSummaryRows = [3, 5, 8, 10].map((clsNum) => {
    const cls = data.school_classes.find((c) => c.numeric_level === clsNum)!;
    const enrolled = data.student_enrollments.filter((e) => {
      const st = data.students.find((s) => s.id === e.student_id);
      return (
        e.academic_session_id === activeSession.id &&
        e.school_class_id === cls.id &&
        st?.status === 'active'
      );
    });
    const res = latestExamResults.filter((r) => r.school_class_id === cls.id);
    const passed = res.filter((r) => r.result_status === 'pass').length;
    const avgPct =
      res.length > 0
        ? res.reduce((sum, r) => sum + r.percentage, 0) / res.length
        : 0;
    const att = computeAttendanceSummary(
      data.attendances.filter(
        (a) => a.academic_session_id === activeSession.id && a.school_class_id === cls.id
      )
    );
    return {
      classId: cls.id,
      className: cls.name,
      activeCount: enrolled.length,
      evaluatedCount: res.length,
      passRate: res.length > 0 ? Math.round((passed / res.length) * 100) : 0,
      avgPct: Math.round(avgPct * 10) / 10,
      attendancePct: att.percentage,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Oakridge Academy · Session {activeSession.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
            {currentUser.role === 'principal'
              ? 'Principal Academic Command Center'
              : currentUser.role === 'staff'
                ? 'Registrar & Office Operations'
                : 'Institutional Administration Overview'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {currentUser.role === 'principal' && pendingExam && (
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              Review Pending Results
            </button>
          )}
          {(currentUser.role === 'admin' || currentUser.role === 'staff') && (
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              Manage Admissions
            </button>
          )}
          {(currentUser.role === 'admin' || currentUser.role === 'principal') && (
            <button
              type="button"
              onClick={() => onNavigate('promotions')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <GraduationCap className="w-4 h-4" />
              Promotion Wizard
            </button>
          )}
        </div>
      </div>

      {/* Pending Approval Callout for Principal / Admin */}
      {pendingExam && (currentUser.role === 'principal' || currentUser.role === 'admin') && (
        <div className="bg-white border border-amber-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <StatusTag label="Pending Approval" tone="amber" />
              <span className="text-sm font-semibold text-slate-900">
                {pendingExam.name}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Class teachers have submitted consolidated marks for {latestExamResults.length}{' '}
              students. Review cohort metrics and approve to lock marks and dispatch PDF marksheets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100/80 transition-colors whitespace-nowrap shrink-0"
          >
            Open Approval Center
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Enrollment</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {activeStudents.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {data.students.filter((s) => s.status === 'left').length} left ·{' '}
            {data.students.filter((s) => s.status === 'graduated').length} graduated alumni
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Average Attendance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {overallAttendance.percentage.toFixed(1)}%
          </p>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full"
              style={{ width: `${Math.min(100, overallAttendance.percentage)}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {latestExam ? `${latestExam.name.split(' ')[0]} Pass Rate` : 'Exam Pass Rate'}
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {overallPassRate.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {latestExamResults.length} students evaluated
          </p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Fee Collection</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {feeRate}%
          </p>
          <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
            {formatCurrency(totalFeePaid)} / {formatCurrency(totalFeeBilled)}
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Active Cohort Performance & Attendance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {latestExam?.name ?? 'Current Session'} summary across active classes
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('exams')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              Inspect Marks
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Class</th>
                  <th className="py-3 px-4 text-right">Active Students</th>
                  <th className="py-3 px-4 text-right">Attendance</th>
                  <th className="py-3 px-4 text-right">Avg Score</th>
                  <th className="py-3 px-6 text-right">Pass Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classSummaryRows.map((row) => (
                  <tr key={row.classId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6 font-semibold text-slate-900">
                      {row.className}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.activeCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.attendancePct.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.avgPct.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <StatusTag
                        label={`${row.passRate}% Pass`}
                        tone={row.passRate >= 85 ? 'emerald' : 'amber'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Notices</h2>
            <button
              type="button"
              onClick={() => onNavigate('notices')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.notices.slice(0, 4).map((notice) => (
              <div key={notice.id} className="px-6 py-4">
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {notice.title}
                </p>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                  {notice.content}
                </p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Audience: {notice.target_audience} · {formatDate(notice.published_at)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Staff quick fees card */}
      {currentUser.role === 'staff' && (
        <section className="bg-white border border-slate-200/80 rounded-xl px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CreditCard className="w-5 h-5 text-indigo-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {data.fee_invoices.filter((f) => f.status !== 'paid').length} Unpaid or Overdue Fee Invoices
              </p>
              <p className="text-xs text-slate-500">
                Record payments, issue receipts, or generate new term invoices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('fees')}
            className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100/70 whitespace-nowrap"
          >
            Open Fee Ledger
          </button>
        </section>
      )}
    </div>
  );
}
