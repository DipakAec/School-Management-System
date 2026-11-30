import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import type { AttendanceStatus, PortalBootstrapPayload } from '../domain/types';
import { computeAttendanceSummary, formatDate } from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface AttendanceViewProps {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

const STATUSES: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];

export function AttendanceView({
  data,
  activeChildId,
  onRefresh,
}: AttendanceViewProps) {
  const { currentUser, activeSession } = data;
  const { notify } = useToast();

  // Parent Read-Only Attendance History
  if (currentUser.role === 'parent') {
    const child =
      data.students.find((s) => s.id === activeChildId) ?? data.students[0];
    const records = child
      ? data.attendances
          .filter(
            (a) => a.student_id === child.id && a.academic_session_id === activeSession.id
          )
          .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date))
      : [];
    const summary = computeAttendanceSummary(records);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Record — {child?.first_name} {child?.last_name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Session {activeSession.name} daily attendance log
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs text-slate-500">Attendance Percentage</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {summary.percentage.toFixed(1)}%
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs text-slate-500">Days Present</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {summary.present}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs text-slate-500">Days Late / Excused</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {summary.late + summary.excused}
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl p-5">
            <p className="text-xs text-slate-500">Days Absent</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
              {summary.absent}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6">Marked By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((rec) => {
                const marker = data.users.find((u) => u.id === rec.marked_by);
                return (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono text-xs text-slate-800">
                      {formatDate(rec.attendance_date)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusTag
                        label={formatStatusLabel(rec.status)}
                        tone={statusToneFor(rec.status)}
                      />
                    </td>
                    <td className="py-3 px-6 text-xs text-slate-500">
                      {marker?.name ?? 'Class Teacher'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Class Teacher / Admin / Principal Daily Register
  const classOptions = useMemo(() => {
    const pairs = new Map<string, { classId: number; sectionId: number; label: string }>();
    for (const a of data.class_subject_teacher) {
      if (a.academic_session_id !== activeSession.id) continue;
      if (currentUser.role === 'teacher' && !(a.teacher_id === currentUser.id && a.is_class_teacher)) {
        continue;
      }
      const key = `${a.school_class_id}-${a.section_id}`;
      if (!pairs.has(key)) {
        const cls = data.school_classes.find((c) => c.id === a.school_class_id);
        const sec = data.sections.find((s) => s.id === a.section_id);
        pairs.set(key, {
          classId: a.school_class_id,
          sectionId: a.section_id,
          label: `${cls?.name ?? 'Class'}-${sec?.name ?? 'A'}`,
        });
      }
    }
    return Array.from(pairs.values());
  }, [data, activeSession.id, currentUser]);

  const [selectedPairKey, setSelectedPairKey] = useState<string>(() =>
    classOptions[0] ? `${classOptions[0].classId}-${classOptions[0].sectionId}` : '5-9'
  );
  const [attendanceDate, setAttendanceDate] = useState('2026-11-29');
  const [draftStatuses, setDraftStatuses] = useState<Record<number, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);

  const [selectedClassId, selectedSectionId] = selectedPairKey.split('-').map(Number);

  const roster = useMemo(() => {
    return data.student_enrollments
      .filter((e) => {
        if (
          e.academic_session_id !== activeSession.id ||
          e.school_class_id !== selectedClassId ||
          e.section_id !== selectedSectionId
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
  }, [data.student_enrollments, data.students, activeSession.id, selectedClassId, selectedSectionId]);

  useEffect(() => {
    const map: Record<number, AttendanceStatus> = {};
    for (const row of roster) {
      const existing = data.attendances.find(
        (a) =>
          a.academic_session_id === activeSession.id &&
          a.student_id === row.student.id &&
          a.attendance_date === attendanceDate
      );
      map[row.student.id] = existing?.status ?? 'present';
    }
    setDraftStatuses(map);
  }, [roster, data.attendances, activeSession.id, attendanceDate]);

  const canMark = classOptions.length > 0;

  const markAllPresent = () => {
    const next: Record<number, AttendanceStatus> = {};
    roster.forEach((r) => {
      next[r.student.id] = 'present';
    });
    setDraftStatuses(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.saveAttendanceBulk({
        school_class_id: selectedClassId,
        section_id: selectedSectionId,
        attendance_date: attendanceDate,
        entries: roster.map((r) => ({
          student_id: r.student.id,
          status: draftStatuses[r.student.id] ?? 'present',
        })),
      });
      onRefresh(res.bootstrap);
      notify('Attendance register saved', 'success', `${roster.length} student records updated for ${formatDate(attendanceDate)}.`);
    } catch (err) {
      notify('Could not save attendance', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const presentCount = Object.values(draftStatuses).filter((s) => s === 'present' || s === 'late').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daily Attendance Register
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Mark daily student attendance for active class rosters (Left-school students are excluded automatically)
          </p>
        </div>
        {canMark && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={markAllPresent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Present
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || roster.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save Attendance'}
            </button>
          </div>
        )}
      </div>

      {!canMark ? (
        <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            Class Teacher Assignment Required
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Daily attendance marking is restricted to each section’s designated Class Teacher,
            Principal, or Administrator.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Select class and section"
                value={selectedPairKey}
                onChange={(e) => setSelectedPairKey(e.target.value)}
                className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg"
              >
                {classOptions.map((opt) => (
                  <option key={`${opt.classId}-${opt.sectionId}`} value={`${opt.classId}-${opt.sectionId}`}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Attendance date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="text-xs font-mono text-slate-600 tabular-nums">
              Attended: {presentCount} / {roster.length} (
              {roster.length > 0 ? Math.round((presentCount / roster.length) * 100) : 0}%)
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-3 px-6">Roll</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Admission No</th>
                    <th className="py-3 px-6 text-right">Attendance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roster.map(({ enrollment, student }) => {
                    const current = draftStatuses[student.id] ?? 'present';
                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-6 font-mono text-xs text-slate-500 tabular-nums">
                          {enrollment.roll_number}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {student.first_name} {student.last_name}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">
                          {student.admission_no}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            {STATUSES.map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  setDraftStatuses((prev) => ({
                                    ...prev,
                                    [student.id]: st,
                                  }))
                                }
                                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                                  current === st
                                    ? st === 'present'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'absent'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-amber-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
