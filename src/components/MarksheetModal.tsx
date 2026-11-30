import React from 'react';
import { Download, Printer } from 'lucide-react';
import type {
  AcademicSession,
  Exam,
  ExamMark,
  ExamResult,
  ExamSchedule,
  SchoolClass,
  Section,
  Student,
  StudentEnrollment,
  Subject,
} from '../domain/types';
import { formatDate } from '../domain/academicRules';
import { downloadOfficialMarksheetPdf } from '../lib/pdfMarksheet';
import { Modal } from './Modal';
import { StatusTag, statusToneFor, formatStatusLabel } from './StatusBadge';
import { useToast } from './ToastProvider';

interface MarksheetModalProps {
  open: boolean;
  onClose: () => void;
  student: Student | null;
  enrollment?: StudentEnrollment;
  schoolClass?: SchoolClass;
  section?: Section;
  session?: AcademicSession;
  exam: Exam | null;
  result: ExamResult | null;
  marks: ExamMark[];
  schedules: ExamSchedule[];
  subjects: Subject[];
  attendancePercentage: number;
  principalName: string;
  classTeacherName: string;
}

export function MarksheetModal({
  open,
  onClose,
  student,
  enrollment,
  schoolClass,
  section,
  session,
  exam,
  result,
  marks,
  schedules,
  subjects,
  attendancePercentage,
  principalName,
  classTeacherName,
}: MarksheetModalProps) {
  const { notify } = useToast();

  if (!student || !exam || !result) return null;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const handleDownloadPdf = () => {
    const filename = downloadOfficialMarksheetPdf({
      student,
      enrollment,
      schoolClass,
      section,
      session,
      exam,
      result,
      marks,
      schedules,
      subjects,
      attendancePercentage,
      principalName,
      classTeacherName,
    });
    notify('Official PDF Marksheet downloaded', 'success', filename);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Official Academic Marksheet"
      subtitle={`${exam.name} · Session ${session?.name ?? '2026-2027'}`}
      size="xl"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
          <div className="text-xs text-slate-500">
            Admission {student.admission_no} · {schoolClass?.name ?? '—'}-{section?.name ?? '—'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Marksheet
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Official PDF
            </button>
          </div>
        </div>

        {/* Printable Marksheet Sheet */}
        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center">
                <img
                  src="/src/assets/images/school_crest_emblem_1796009461852.jpg"
                  alt="Oakridge Academy Crest"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight">Oakridge Academy</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Official Statement of Academic Marks · Session {session?.name ?? '2026-2027'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold">{exam.name}</p>
              <p className="text-xs text-slate-300 mt-0.5">
                {exam.result_status === 'published'
                  ? `Approved ${formatDate(exam.approved_at)}`
                  : 'Provisional Pre-Approval Preview'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-6 py-4 bg-slate-50 border-b border-slate-200 text-xs">
            <div>
              <p className="text-slate-500">Student Name</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {student.first_name} {student.last_name}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Admission No</p>
              <p className="font-mono font-medium text-slate-900 mt-0.5">
                {student.admission_no}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Class & Roll No</p>
              <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {schoolClass?.name ?? '—'}-{section?.name ?? '—'} · Roll {enrollment?.roll_number ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Attendance</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {attendancePercentage.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6">Code</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4 text-right">Max</th>
                  <th className="py-3 px-4 text-right">Pass</th>
                  <th className="py-3 px-4 text-right">Obtained</th>
                  <th className="py-3 px-4 text-center">Grade</th>
                  <th className="py-3 px-6">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((sched) => {
                  const subj = subjectMap.get(sched.subject_id);
                  const mark = marks.find(
                    (m) => m.exam_schedule_id === sched.id || m.subject_id === sched.subject_id
                  );
                  const isPass =
                    mark && !mark.is_absent && mark.marks_obtained >= sched.pass_marks;
                  return (
                    <tr key={sched.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-mono text-xs text-slate-500">
                        {subj?.code ?? '—'}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {subj?.name ?? 'Subject'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {sched.max_marks}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {sched.pass_marks}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                          isPass ? 'text-slate-900' : 'text-rose-600'
                        }`}
                      >
                        {mark?.is_absent ? 'AB' : (mark?.marks_obtained ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-900">
                        {mark?.grade ?? '—'}
                      </td>
                      <td className="py-3 px-6 text-xs text-slate-600">
                        {mark?.teacher_remarks ?? '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                  <td colSpan={2} className="py-3 px-6 text-xs">
                    Consolidated Result
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {result.total_max_marks}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-400">—</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {result.total_obtained_marks}
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    {result.overall_grade}
                  </td>
                  <td className="py-3 px-6">
                    <StatusTag
                      label={formatStatusLabel(result.result_status)}
                      tone={statusToneFor(result.result_status)}
                    />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 bg-white">
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Overall Percentage</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.percentage.toFixed(2)}%
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Overall Grade</p>
              <p className="text-xl font-bold font-mono text-indigo-600 mt-1">
                {result.overall_grade}
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-slate-500">Class Rank</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {result.class_rank ? `#${result.class_rank}` : 'Unranked'}
              </p>
            </div>
          </div>

          <div className="px-6 py-5 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="text-xs text-slate-500">
              <p className="font-medium text-slate-700">Grading Scale</p>
              <p className="mt-1">
                A+ (90–100) · A (80–89) · B+ (70–79) · B (60–69) · C (50–59) · D (35–49) · F (&lt;35)
              </p>
            </div>
            <div className="flex items-center gap-10 text-xs">
              <div>
                <div className="w-32 border-b border-slate-300 pb-1 font-medium text-slate-900">
                  {classTeacherName}
                </div>
                <p className="text-slate-500 mt-1">Class Teacher</p>
              </div>
              <div>
                <div className="w-36 border-b border-slate-300 pb-1 font-medium text-slate-900">
                  {principalName}
                </div>
                <p className="text-slate-500 mt-1">Principal</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
