import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import type {
  Exam,
  ExamResult,
  PortalBootstrapPayload,
  Student,
} from '../domain/types';
import { computeAttendanceSummary, formatDate } from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { ConfirmModal } from '../components/Modal';
import { MarksheetModal } from '../components/MarksheetModal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface PrincipalApprovalViewProps {
  data: PortalBootstrapPayload;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

export function PrincipalApprovalView({
  data,
  onRefresh,
}: PrincipalApprovalViewProps) {
  const { notify } = useToast();

  const [selectedExamId, setSelectedExamId] = useState<number>(
    () =>
      data.exams.find((e) => e.result_status === 'submitted_for_approval')?.id ??
      data.exams[data.exams.length - 1]?.id ??
      1
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<{
    student: Student;
    exam: Exam;
    result: ExamResult;
  } | null>(null);

  const selectedExam =
    data.exams.find((e) => e.id === selectedExamId) ?? data.exams[0];

  const examResults = useMemo(
    () =>
      selectedExam
        ? data.exam_results.filter((r) => r.exam_id === selectedExam.id)
        : [],
    [data.exam_results, selectedExam]
  );

  const examDispatches = useMemo(
    () =>
      selectedExam
        ? data.email_dispatch_logs.filter((d) => d.exam_id === selectedExam.id)
        : [],
    [data.email_dispatch_logs, selectedExam]
  );

  const classCohorts = useMemo(() => {
    if (!selectedExam) return [];
    const grouped = new Map<string, ExamResult[]>();
    for (const r of examResults) {
      const key = `${r.school_class_id}-${r.section_id}`;
      const list = grouped.get(key) ?? [];
      list.push(r);
      grouped.set(key, list);
    }
    return Array.from(grouped.entries()).map(([key, rows]) => {
      const [cid, sid] = key.split('-').map(Number);
      const cls = data.school_classes.find((c) => c.id === cid);
      const sec = data.sections.find((s) => s.id === sid);
      const passed = rows.filter((r) => r.result_status === 'pass').length;
      const avg =
        rows.reduce((sum, r) => sum + r.percentage, 0) / Math.max(rows.length, 1);
      const top = [...rows]
        .filter((r) => r.result_status === 'pass')
        .sort((a, b) => b.percentage - a.percentage)
        .slice(0, 3);
      return {
        key,
        classLabel: `${cls?.name ?? 'Class'}-${sec?.name ?? 'A'}`,
        total: rows.length,
        passed,
        failed: rows.length - passed,
        passRate: Math.round((passed / Math.max(rows.length, 1)) * 1000) / 10,
        avgPct: Math.round(avg * 10) / 10,
        topPerformers: top,
      };
    });
  }, [examResults, selectedExam, data.school_classes, data.sections]);

  const subjectAverages = useMemo(() => {
    if (!selectedExam) return [];
    return data.subjects.map((subj) => {
      const marks = data.exam_marks.filter(
        (m) => m.exam_id === selectedExam.id && m.subject_id === subj.id && !m.is_absent
      );
      const avg =
        marks.length > 0
          ? marks.reduce((sum, m) => sum + m.marks_obtained, 0) / marks.length
          : 0;
      return {
        subject: subj,
        count: marks.length,
        avg: Math.round(avg * 10) / 10,
      };
    });
  }, [data.subjects, data.exam_marks, selectedExam]);

  const totalEvaluated = examResults.length;
  const totalPassed = examResults.filter((r) => r.result_status === 'pass').length;
  const overallPassRate =
    totalEvaluated > 0 ? Math.round((totalPassed / totalEvaluated) * 1000) / 10 : 0;

  const handleApprovePublish = async () => {
    if (!selectedExam) return;
    setApproving(true);
    try {
      const res = await api.approveExam(selectedExam.id);
      onRefresh(res.bootstrap);
      setConfirmOpen(false);
      notify(
        'Examination results approved & published',
        'success',
        `Marks locked and ${res.dispatchedCount} individualized PDF marksheet emails dispatched to parents.`
      );
    } catch (err) {
      notify('Approval failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Principal Result Approval & Marksheet Dispatch
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Review cohort pass percentages, verify report cards, lock marks, and trigger automated parent PDF emails
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select examination to review"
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

          {selectedExam && selectedExam.result_status !== 'published' && (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              Approve & Publish Entire Exam Result
            </button>
          )}
        </div>
      </div>

      {/* Status & KPI Strip */}
      {selectedExam && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Approval Status</p>
            <div className="mt-2">
              <StatusTag
                label={formatStatusLabel(selectedExam.result_status)}
                tone={statusToneFor(selectedExam.result_status)}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">
              {selectedExam.approved_at
                ? `Published ${formatDate(selectedExam.approved_at)}`
                : 'Awaiting Principal sign-off'}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Overall Pass Rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {overallPassRate.toFixed(1)}%
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {totalPassed} passed · {totalEvaluated - totalPassed} failed
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Evaluated Students</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {totalEvaluated}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Across {classCohorts.length} active sections
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Queued PDF Emails Sent</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {examDispatches.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Individualized per linked student
            </p>
          </div>
        </div>
      )}

      {/* Cohort Breakdown & Subject Averages */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">
              Class-Wise Pass Rates & Top Performers
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Class</th>
                  <th className="py-3 px-4 text-right">Pass / Total</th>
                  <th className="py-3 px-4 text-right">Avg %</th>
                  <th className="py-3 px-6">Top Performer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classCohorts.map((c) => {
                  const leader = c.topPerformers[0];
                  const leaderStudent = leader
                    ? data.students.find((s) => s.id === leader.student_id)
                    : null;
                  return (
                    <tr key={c.key} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6 font-semibold text-slate-900">
                        {c.classLabel}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900">
                          {c.passed}/{c.total}
                        </span>
                        <span className="text-slate-500 ml-1.5">({c.passRate}%)</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {c.avgPct.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-6">
                        {leader && leaderStudent && selectedExam ? (
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span>
                              <strong className="text-slate-900">
                                {leaderStudent.first_name} {leaderStudent.last_name}
                              </strong>{' '}
                              <span className="font-mono text-indigo-700">
                                ({leader.percentage.toFixed(1)}%)
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewTarget({
                                  student: leaderStudent,
                                  exam: selectedExam,
                                  result: leader,
                                })
                              }
                              className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">
              Subject Averages
            </h2>
          </div>
          <div className="p-6 space-y-4">
            {subjectAverages.map(({ subject, avg }) => (
              <div key={subject.id}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-800">{subject.name}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {avg.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${Math.min(100, avg)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Individualized Queued PDF Marksheet Dispatch Log */}
      <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <MailCheck className="w-4 h-4 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Automated PDF Marksheet Email Dispatch Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Multi-child parents receive one individualized marksheet email & PDF attachment per child
              </p>
            </div>
          </div>
          {selectedExam?.result_status === 'published' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
              <Lock className="w-3.5 h-3.5" />
              Marks Locked & Dispatched
            </span>
          )}
        </div>

        {examDispatches.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Student</th>
                  <th className="py-3 px-4">Parent Recipient</th>
                  <th className="py-3 px-4">Attached Official PDF</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Dispatched At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {examDispatches.slice(0, 15).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-semibold text-slate-900 text-xs">
                      {log.student_name}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {log.parent_email}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-indigo-700">
                      {log.pdf_filename}
                    </td>
                    <td className="py-3 px-4">
                      <StatusTag
                        label={formatStatusLabel(log.status)}
                        tone={statusToneFor(log.status)}
                      />
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-xs text-slate-500">
                      {formatDate(log.dispatched_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              No marksheets dispatched yet for {selectedExam?.name}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Click “Approve & Publish Entire Exam Result” above to lock marks and dispatch
              individualized PDF report cards to every linked parent email.
            </p>
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleApprovePublish}
        busy={approving}
        title="Approve & Publish Entire Examination Result?"
        description={`Publishing "${selectedExam?.name}" permanently locks all marks from teacher edits and queues individualized Official PDF Marksheet emails for all ${totalEvaluated} evaluated students (parents with multiple children receive separate individualized emails per child).`}
        confirmLabel="Approve, Lock & Dispatch PDFs"
      />

      {previewTarget && (
        <MarksheetModal
          open={true}
          onClose={() => setPreviewTarget(null)}
          student={previewTarget.student}
          enrollment={data.student_enrollments.find(
            (e) =>
              e.student_id === previewTarget.student.id &&
              e.academic_session_id === previewTarget.exam.academic_session_id
          )}
          schoolClass={data.school_classes.find(
            (c) => c.id === previewTarget.result.school_class_id
          )}
          section={data.sections.find(
            (s) => s.id === previewTarget.result.section_id
          )}
          session={data.academic_sessions.find(
            (s) => s.id === previewTarget.exam.academic_session_id
          )}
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
          attendancePercentage={
            computeAttendanceSummary(
              data.attendances.filter((a) => a.student_id === previewTarget.student.id)
            ).percentage
          }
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
