import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Save,
  Send,
} from 'lucide-react';
import type {
  Exam,
  ExamResult,
  PortalBootstrapPayload,
  Student,
} from '../domain/types';
import {
  calculateGrade,
  computeAttendanceSummary,
  formatDate,
} from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { MarksheetModal } from '../components/MarksheetModal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface ExamsAndMarksViewProps {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

interface DraftMarkRow {
  marks_obtained: string;
  is_absent: boolean;
  teacher_remarks: string;
}

export function ExamsAndMarksView({
  data,
  activeChildId,
  onRefresh,
}: ExamsAndMarksViewProps) {
  const { currentUser, activeSession } = data;
  const { notify } = useToast();

  // Marksheet preview modal state
  const [previewTarget, setPreviewTarget] = useState<{
    student: Student;
    exam: Exam;
    result: ExamResult;
  } | null>(null);

  // --- PARENT VIEW ---
  if (currentUser.role === 'parent') {
    const child =
      data.students.find((s) => s.id === activeChildId) ?? data.students[0];
    const enr = child
      ? data.student_enrollments.find(
          (e) => e.student_id === child.id && e.academic_session_id === activeSession.id
        )
      : undefined;
    const cls = data.school_classes.find((c) => c.id === enr?.school_class_id);
    const sec = data.sections.find((s) => s.id === enr?.section_id);
    const childResults = child
      ? data.exam_results.filter((r) => r.student_id === child.id)
      : [];
    const childSchedules = enr
      ? data.exam_schedules.filter(
          (sc) =>
            sc.school_class_id === enr.school_class_id &&
            sc.section_id === enr.section_id
        )
      : [];

    const childAttendancePct = child
      ? computeAttendanceSummary(
          data.attendances.filter((a) => a.student_id === child.id)
        ).percentage
      : 100;

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Examinations & Report Cards — {child?.first_name} {child?.last_name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {cls?.name}-{sec?.name} · Session {activeSession.name}
          </p>
        </div>

        {/* Published Report Cards */}
        <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">
              Published Report Cards & Official PDF Marksheets
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {childResults.map((res) => {
              const exam = data.exams.find((e) => e.id === res.exam_id);
              if (!exam || !child) return null;
              return (
                <div
                  key={res.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <p className="text-sm font-semibold text-slate-900">{exam.name}</p>
                      <StatusTag
                        label={formatStatusLabel(res.result_status)}
                        tone={statusToneFor(res.result_status)}
                      />
                    </div>
                    <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                      Score: {res.total_obtained_marks}/{res.total_max_marks} ({res.percentage.toFixed(2)}%) · Grade {res.overall_grade} · Class Rank{' '}
                      {res.class_rank ? `#${res.class_rank}` : 'Unranked'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewTarget({ student: child, exam, result: res })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Preview & Download Official PDF
                  </button>
                </div>
              );
            })}
            {childResults.length === 0 && (
              <p className="px-6 py-8 text-sm text-slate-500 text-center">
                No published report cards yet for {child?.first_name}.
              </p>
            )}
          </div>
        </section>

        {/* Exam Schedules */}
        <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">
              Examination Timetable ({cls?.name}-{sec?.name})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Examination</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Date & Timing</th>
                  <th className="py-3 px-4">Room</th>
                  <th className="py-3 px-6 text-right">Max / Pass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {childSchedules.map((sc) => {
                  const exam = data.exams.find((e) => e.id === sc.exam_id);
                  const subj = data.subjects.find((s) => s.id === sc.subject_id);
                  return (
                    <tr key={sc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 text-xs font-medium text-slate-800">
                        {exam?.name}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {subj?.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(sc.exam_date)} · {sc.start_time}–{sc.end_time}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{sc.room_no}</td>
                      <td className="py-3 px-6 text-right font-mono text-xs tabular-nums text-slate-700">
                        {sc.max_marks} / {sc.pass_marks}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {previewTarget && (
          <MarksheetModal
            open={true}
            onClose={() => setPreviewTarget(null)}
            student={previewTarget.student}
            enrollment={enr}
            schoolClass={cls}
            section={sec}
            session={activeSession}
            exam={previewTarget.exam}
            result={previewTarget.result}
            marks={data.exam_marks.filter(
              (m) =>
                m.exam_id === previewTarget.exam.id &&
                m.student_id === previewTarget.student.id
            )}
            schedules={data.exam_schedules.filter(
              (sc) =>
                sc.exam_id === previewTarget.exam.id &&
                sc.school_class_id === previewTarget.result.school_class_id &&
                sc.section_id === previewTarget.result.section_id
            )}
            subjects={data.subjects}
            attendancePercentage={childAttendancePct}
            principalName={
              data.users.find((u) => u.role === 'principal')?.name ?? 'Dr. Margaret Sterling'
            }
            classTeacherName={
              data.users.find(
                (u) =>
                  u.id ===
                  data.class_subject_teacher.find(
                    (a) =>
                      a.school_class_id === previewTarget.result.school_class_id &&
                      a.section_id === previewTarget.result.section_id &&
                      a.is_class_teacher
                  )?.teacher_id
              )?.name ?? 'Class Teacher'
            }
          />
        )}
      </div>
    );
  }

  // --- TEACHER / ADMIN / PRINCIPAL MARKS ENTRY & SCHEDULES ---
  const [selectedExamId, setSelectedExamId] = useState<number>(
    () =>
      data.exams.find((e) => e.result_status !== 'published')?.id ??
      data.exams[data.exams.length - 1]?.id ??
      1
  );
  const [activeTab, setActiveTab] = useState<'marks' | 'schedules'>('marks');

  const selectedExam = data.exams.find((e) => e.id === selectedExamId) ?? data.exams[0];
  const isLocked = selectedExam?.result_status === 'published';

  // Available schedules filtered by teacher allocation if teacher
  const availableSchedules = useMemo(() => {
    if (!selectedExam) return [];
    const examScheds = data.exam_schedules.filter((s) => s.exam_id === selectedExam.id);
    if (currentUser.role !== 'teacher') return examScheds;
    return examScheds.filter((sc) =>
      data.class_subject_teacher.some(
        (a) =>
          a.academic_session_id === selectedExam.academic_session_id &&
          a.teacher_id === currentUser.id &&
          a.school_class_id === sc.school_class_id &&
          a.section_id === sc.section_id &&
          (a.subject_id === sc.subject_id || a.is_class_teacher)
      )
    );
  }, [data.exam_schedules, data.class_subject_teacher, selectedExam, currentUser]);

  const [selectedScheduleId, setSelectedScheduleId] = useState<number>(0);

  useEffect(() => {
    if (
      availableSchedules.length > 0 &&
      !availableSchedules.some((s) => s.id === selectedScheduleId)
    ) {
      // Prefer Class 5-A Math if present
      const preferred =
        availableSchedules.find(
          (s) => s.school_class_id === 5 && s.subject_id === 1
        ) ?? availableSchedules[0];
      setSelectedScheduleId(preferred.id);
    }
  }, [availableSchedules, selectedScheduleId]);

  const activeSchedule =
    availableSchedules.find((s) => s.id === selectedScheduleId) ?? availableSchedules[0];

  const classRoster = useMemo(() => {
    if (!activeSchedule || !selectedExam) return [];
    return data.student_enrollments
      .filter((e) => {
        if (
          e.academic_session_id !== selectedExam.academic_session_id ||
          e.school_class_id !== activeSchedule.school_class_id ||
          e.section_id !== activeSchedule.section_id
        ) {
          return false;
        }
        const st = data.students.find((s) => s.id === e.student_id);
        return st?.status === 'active';
      })
      .map((e) => ({
        enrollment: e,
        student: data.students.find((s) => s.id === e.student_id)!,
      }))
      .sort((a, b) => a.enrollment.roll_number.localeCompare(b.enrollment.roll_number));
  }, [activeSchedule, selectedExam, data.student_enrollments, data.students]);

  const [gridState, setGridState] = useState<Record<number, DraftMarkRow>>({});
  const [savingMarks, setSavingMarks] = useState(false);
  const [submittingClass, setSubmittingClass] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Create exam modal
  const [createExamOpen, setCreateExamOpen] = useState(false);
  const [newExamName, setNewExamName] = useState('');
  const [newExamStart, setNewExamStart] = useState('2027-02-15');
  const [newExamEnd, setNewExamEnd] = useState('2027-02-22');
  const [busyCreateExam, setBusyCreateExam] = useState(false);

  useEffect(() => {
    if (!activeSchedule || !selectedExam) return;
    const next: Record<number, DraftMarkRow> = {};
    for (const row of classRoster) {
      const existing = data.exam_marks.find(
        (m) =>
          m.exam_id === selectedExam.id &&
          m.exam_schedule_id === activeSchedule.id &&
          m.student_id === row.student.id
      );
      next[row.student.id] = {
        marks_obtained: existing ? String(existing.marks_obtained) : '',
        is_absent: existing?.is_absent ?? false,
        teacher_remarks: existing?.teacher_remarks ?? '',
      };
    }
    setGridState(next);
  }, [activeSchedule?.id, selectedExam?.id, classRoster, data.exam_marks]);

  const isClassTeacherForSchedule = useMemo(() => {
    if (!activeSchedule || !selectedExam) return false;
    if (currentUser.role === 'admin' || currentUser.role === 'principal') return true;
    return data.class_subject_teacher.some(
      (a) =>
        a.academic_session_id === selectedExam.academic_session_id &&
        a.teacher_id === currentUser.id &&
        a.school_class_id === activeSchedule.school_class_id &&
        a.section_id === activeSchedule.section_id &&
        a.is_class_teacher
    );
  }, [activeSchedule, selectedExam, currentUser, data.class_subject_teacher]);

  const handleSaveMarks = async () => {
    if (!selectedExam || !activeSchedule) return;
    setSavingMarks(true);
    try {
      const entries = classRoster.map(({ student }) => {
        const draft = gridState[student.id];
        return {
          student_id: student.id,
          marks_obtained: draft?.is_absent ? 0 : Number(draft?.marks_obtained || 0),
          is_absent: Boolean(draft?.is_absent),
          teacher_remarks: draft?.teacher_remarks || undefined,
        };
      });
      const res = await api.saveMarksBulk(selectedExam.id, {
        exam_schedule_id: activeSchedule.id,
        entries,
      });
      onRefresh(res.bootstrap);
      notify('Subject marks saved', 'success', 'Consolidated grades and class ranks recalculated.');
    } catch (err) {
      notify('Marks validation failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSubmitClassResults = async () => {
    if (!selectedExam || !activeSchedule) return;
    setSubmittingClass(true);
    try {
      const res = await api.submitClassResults(selectedExam.id, {
        school_class_id: activeSchedule.school_class_id,
        section_id: activeSchedule.section_id,
      });
      onRefresh(res.bootstrap);
      notify(
        'Class results submitted to Principal',
        'success',
        'Consolidated marksheets are now queued in the Principal Result Approval Center.'
      );
    } catch (err) {
      notify('Submission failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingClass(false);
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyCreateExam(true);
    try {
      const res = await api.createExam({
        name: newExamName,
        start_date: newExamStart,
        end_date: newExamEnd,
      });
      onRefresh(res.bootstrap);
      const newest = res.bootstrap.exams[res.bootstrap.exams.length - 1];
      if (newest) setSelectedExamId(newest.id);
      setCreateExamOpen(false);
      setNewExamName('');
      notify('Examination & schedules created', 'success');
    } catch (err) {
      notify('Failed to create exam', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyCreateExam(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Examinations & Marks Entry Grid
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Spreadsheet-style marks entry with auto-grade calculation, keyboard navigation, and Class Teacher submission
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateExamOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Examination
        </button>
      </div>

      {/* Exam & Mode Controls */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select examination"
            value={selectedExam?.id ?? ''}
            onChange={(e) => setSelectedExamId(Number(e.target.value))}
            className="px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
          >
            {data.exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>

          {selectedExam && (
            <StatusTag
              label={formatStatusLabel(selectedExam.result_status)}
              tone={statusToneFor(selectedExam.result_status)}
            />
          )}

          {activeTab === 'marks' && availableSchedules.length > 0 && (
            <select
              aria-label="Select class and subject for marks entry"
              value={activeSchedule?.id ?? ''}
              onChange={(e) => setSelectedScheduleId(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg"
            >
              {availableSchedules.map((sc) => {
                const cls = data.school_classes.find((c) => c.id === sc.school_class_id);
                const sec = data.sections.find((s) => s.id === sc.section_id);
                const subj = data.subjects.find((s) => s.id === sc.subject_id);
                return (
                  <option key={sc.id} value={sc.id}>
                    {cls?.name}-{sec?.name} · {subj?.name} (Max {sc.max_marks})
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('marks')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'marks'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Marks Entry Grid
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schedules')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'schedules'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Exam Schedules ({availableSchedules.length})
          </button>
        </div>
      </div>

      {/* Published Lock Banner */}
      {isLocked && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl px-5 py-3.5 flex items-center gap-3 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            <strong>{selectedExam.name}</strong> was approved and published on{' '}
            {formatDate(selectedExam.approved_at)}. All marks are permanently locked from editing.
          </span>
        </div>
      )}

      {activeTab === 'marks' && activeSchedule ? (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              <span className="font-semibold text-slate-900">
                {data.school_classes.find((c) => c.id === activeSchedule.school_class_id)?.name}-
                {data.sections.find((s) => s.id === activeSchedule.section_id)?.name} ·{' '}
                {data.subjects.find((s) => s.id === activeSchedule.subject_id)?.name}
              </span>
              <span className="mx-2">·</span>
              <span className="font-mono">
                Max {activeSchedule.max_marks} · Pass {activeSchedule.pass_marks}
              </span>
              <span className="mx-2 hidden sm:inline">·</span>
              <span className="hidden sm:inline">Use Enter / Arrow keys to move rows</span>
            </div>

            {!isLocked && (
              <div className="flex flex-wrap items-center gap-2">
                {isClassTeacherForSchedule && (
                  <button
                    type="button"
                    onClick={handleSubmitClassResults}
                    disabled={submittingClass}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submittingClass ? 'Submitting…' : 'Submit Class Results to Principal'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveMarks}
                  disabled={savingMarks}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingMarks ? 'Saving…' : 'Save Subject Marks'}
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Roll</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4 w-36">
                    Marks (/ {activeSchedule.max_marks})
                  </th>
                  <th className="py-3 px-4 text-center w-24">Absent</th>
                  <th className="py-3 px-4 text-center w-24">Grade</th>
                  <th className="py-3 px-4 w-28">Status</th>
                  <th className="py-3 px-6">Teacher Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classRoster.map(({ enrollment, student }, idx) => {
                  const row = gridState[student.id] ?? {
                    marks_obtained: '',
                    is_absent: false,
                    teacher_remarks: '',
                  };
                  const numVal = row.is_absent ? 0 : Number(row.marks_obtained || 0);
                  const invalid =
                    !row.is_absent &&
                    (numVal < 0 || numVal > activeSchedule.max_marks || Number.isNaN(numVal));
                  const gradeInfo = calculateGrade(
                    numVal,
                    activeSchedule.max_marks,
                    row.is_absent
                  );
                  const passed = !row.is_absent && !invalid && numVal >= activeSchedule.pass_marks;

                  return (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-6 font-mono text-xs text-slate-500 tabular-nums">
                        {enrollment.roll_number}
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900 text-sm">
                          {student.first_name} {student.last_name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {student.admission_no}
                        </p>
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          ref={(el) => {
                            inputRefs.current[idx] = el;
                          }}
                          type="number"
                          min={0}
                          max={activeSchedule.max_marks}
                          step="0.5"
                          disabled={isLocked || row.is_absent}
                          aria-label={`Marks for ${student.first_name} ${student.last_name}`}
                          value={row.is_absent ? '' : row.marks_obtained}
                          placeholder={row.is_absent ? 'AB' : '0'}
                          onChange={(e) =>
                            setGridState((prev) => ({
                              ...prev,
                              [student.id]: {
                                ...row,
                                marks_obtained: e.target.value,
                              },
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              inputRefs.current[idx + 1]?.focus();
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              inputRefs.current[idx - 1]?.focus();
                            }
                          }}
                          className={`w-28 px-2.5 py-1.5 text-sm font-mono tabular-nums border rounded-md ${
                            invalid
                              ? 'border-rose-500 bg-rose-50 text-rose-700'
                              : 'border-slate-200 bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400'
                          }`}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          aria-label={`Mark ${student.first_name} ${student.last_name} absent`}
                          checked={row.is_absent}
                          onChange={(e) =>
                            setGridState((prev) => ({
                              ...prev,
                              [student.id]: {
                                ...row,
                                is_absent: e.target.checked,
                              },
                            }))
                          }
                          className="w-4 h-4 accent-indigo-600 rounded"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono font-semibold text-slate-900">
                        {invalid ? '!' : gradeInfo.grade}
                      </td>
                      <td className="py-2.5 px-4">
                        {invalid ? (
                          <StatusTag label="Invalid" tone="rose" />
                        ) : (
                          <StatusTag
                            label={row.is_absent ? 'Absent' : passed ? 'Pass' : 'Fail'}
                            tone={passed ? 'emerald' : 'rose'}
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-6">
                        <input
                          type="text"
                          disabled={isLocked}
                          aria-label={`Remarks for ${student.first_name} ${student.last_name}`}
                          value={row.teacher_remarks}
                          onChange={(e) =>
                            setGridState((prev) => ({
                              ...prev,
                              [student.id]: {
                                ...row,
                                teacher_remarks: e.target.value,
                              },
                            }))
                          }
                          placeholder="Optional subject comment…"
                          className="w-full min-w-[180px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white disabled:bg-slate-100"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Class</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Exam Date</th>
                  <th className="py-3 px-4">Timing & Room</th>
                  <th className="py-3 px-6 text-right">Max / Pass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {availableSchedules.map((sc) => {
                  const cls = data.school_classes.find((c) => c.id === sc.school_class_id);
                  const sec = data.sections.find((s) => s.id === sc.section_id);
                  const subj = data.subjects.find((s) => s.id === sc.subject_id);
                  return (
                    <tr key={sc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-semibold text-slate-900">
                        {cls?.name}-{sec?.name}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{subj?.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">
                        {formatDate(sc.exam_date)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {sc.start_time}–{sc.end_time} · {sc.room_no}
                      </td>
                      <td className="py-3 px-6 text-right font-mono text-xs tabular-nums text-slate-700">
                        {sc.max_marks} / {sc.pass_marks}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Examination Modal */}
      <Modal
        open={createExamOpen}
        onClose={() => setCreateExamOpen(false)}
        title="Create New Examination"
        subtitle={`Creates an examination for Session ${activeSession.name} and scaffolds schedules for active classes`}
      >
        <form onSubmit={handleCreateExam} className="space-y-4">
          <div>
            <label htmlFor="ex-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Examination Title
            </label>
            <input
              id="ex-name"
              required
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
              placeholder="e.g., Unit Assessment III 2027"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-start" className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date
              </label>
              <input
                id="ex-start"
                type="date"
                required
                value={newExamStart}
                onChange={(e) => setNewExamStart(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ex-end" className="block text-xs font-semibold text-slate-700 mb-1">
                End Date
              </label>
              <input
                id="ex-end"
                type="date"
                required
                value={newExamEnd}
                onChange={(e) => setNewExamEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateExamOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyCreateExam}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busyCreateExam ? 'Creating…' : 'Create & Schedule'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
