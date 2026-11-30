import React, { useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  UserMinus,
  Eye,
} from 'lucide-react';
import type {
  Exam,
  ExamResult,
  PortalBootstrapPayload,
  Student,
  StudentStatus,
} from '../domain/types';
import { computeAttendanceSummary, formatDate } from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { MarksheetModal } from '../components/MarksheetModal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface StudentsViewProps {
  data: PortalBootstrapPayload;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

export function StudentsView({ data, onRefresh }: StudentsViewProps) {
  const { currentUser, activeSession } = data;
  const { notify } = useToast();
  const canManage = currentUser.role === 'admin' || currentUser.role === 'staff';

  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('active');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  // Admission Modal State
  const [admitOpen, setAdmitOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('2016-05-10');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('female');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [address, setAddress] = useState('240 Cedar Lane, Oakridge');
  const [admitClassId, setAdmitClassId] = useState<number>(5);
  const [admitSectionId, setAdmitSectionId] = useState<number>(9);
  const [parentMode, setParentMode] = useState<'existing' | 'new'>('existing');
  const [existingParentId, setExistingParentId] = useState<number>(7);
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [relationship, setRelationship] = useState<'father' | 'mother' | 'guardian'>('mother');
  const [busyAdmit, setBusyAdmit] = useState(false);

  // Left School Modal State
  const [leftTarget, setLeftTarget] = useState<Student | null>(null);
  const [leftDate, setLeftDate] = useState('2026-11-29');
  const [tcNumber, setTcNumber] = useState('');
  const [leavingReason, setLeavingReason] = useState('');
  const [busyLeft, setBusyLeft] = useState(false);

  // Profile & History Drawer State
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [marksheetTarget, setMarksheetTarget] = useState<{
    student: Student;
    exam: Exam;
    result: ExamResult;
  } | null>(null);

  const parentsList = useMemo(
    () => data.users.filter((u) => u.role === 'parent'),
    [data.users]
  );

  const sectionsForAdmitClass = useMemo(
    () => data.sections.filter((s) => s.school_class_id === admitClassId),
    [data.sections, admitClassId]
  );

  const getLatestEnrollment = (studentId: number) => {
    const enrs = data.student_enrollments
      .filter((e) => e.student_id === studentId)
      .sort((a, b) => b.academic_session_id - a.academic_session_id);
    return enrs[0];
  };

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.students.filter((st) => {
      if (statusFilter !== 'all' && st.status !== statusFilter) return false;
      const enr = getLatestEnrollment(st.id);
      if (classFilter !== 'all' && String(enr?.school_class_id ?? '') !== classFilter) {
        return false;
      }
      if (!q) return true;
      return (
        `${st.first_name} ${st.last_name}`.toLowerCase().includes(q) ||
        st.admission_no.toLowerCase().includes(q) ||
        (st.tc_number ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.students, data.student_enrollments, statusFilter, classFilter, query]);

  const counts = useMemo(
    () => ({
      active: data.students.filter((s) => s.status === 'active').length,
      left: data.students.filter((s) => s.status === 'left').length,
      graduated: data.students.filter((s) => s.status === 'graduated').length,
      all: data.students.length,
    }),
    [data.students]
  );

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAdmit(true);
    try {
      const res = await api.admitStudent({
        first_name: firstName,
        last_name: lastName,
        dob,
        gender,
        blood_group: bloodGroup,
        address,
        school_class_id: admitClassId,
        section_id: admitSectionId,
        existing_parent_id: parentMode === 'existing' ? existingParentId : undefined,
        parent_name: parentMode === 'new' ? parentName : undefined,
        parent_email: parentMode === 'new' ? parentEmail : undefined,
        parent_phone: parentMode === 'new' ? parentPhone : undefined,
        relationship,
      });
      onRefresh(res.bootstrap);
      setAdmitOpen(false);
      setFirstName('');
      setLastName('');
      setParentName('');
      setParentEmail('');
      notify('Student admitted & enrolled', 'success', `${firstName} ${lastName} added to Session ${activeSession.name}.`);
    } catch (err) {
      notify('Admission failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyAdmit(false);
    }
  };

  const handleLeftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leftTarget) return;
    setBusyLeft(true);
    try {
      const res = await api.markStudentLeft(leftTarget.id, {
        left_date: leftDate,
        tc_number: tcNumber,
        leaving_reason: leavingReason,
      });
      onRefresh(res.bootstrap);
      notify(
        'Student departure recorded',
        'info',
        `${leftTarget.first_name} ${leftTarget.last_name} moved to Left School (TC: ${tcNumber}). Historical marksheets remain archived.`
      );
      setLeftTarget(null);
      setTcNumber('');
      setLeavingReason('');
    } catch (err) {
      notify('Unable to process departure', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyLeft(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Directory & Lifecycle
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Admissions, active class rosters, Transfer Certificate departures, and historical archives
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setAdmitOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Student Admission
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['active', `Active (${counts.active})`],
              ['left', `Left School (${counts.left})`],
              ['graduated', `Graduated (${counts.graduated})`],
              ['all', `All (${counts.all})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, admission no, TC…"
              aria-label="Filter students"
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500"
            />
          </div>
          <select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Classes</option>
            {data.school_classes.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Admission No</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Class & Roll</th>
                <th className="py-3 px-4">Primary Parent</th>
                <th className="py-3 px-4">Status / TC</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((st) => {
                const enr = getLatestEnrollment(st.id);
                const cls = data.school_classes.find((c) => c.id === enr?.school_class_id);
                const sec = data.sections.find((s) => s.id === enr?.section_id);
                const ps = data.parent_student.find((p) => p.student_id === st.id);
                const parent = data.users.find((u) => u.id === ps?.parent_id);

                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {st.admission_no}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">
                        {st.first_name} {st.last_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        DOB {formatDate(st.dob)} · {st.blood_group}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <span className="font-medium">
                        {cls?.name ?? '—'}-{sec?.name ?? '—'}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="font-mono tabular-nums">Roll {enr?.roll_number ?? '—'}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className="font-medium text-slate-800">{parent?.name ?? '—'}</p>
                      <p className="text-slate-500 font-mono">{parent?.email ?? ''}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <StatusTag
                          label={formatStatusLabel(st.status)}
                          tone={statusToneFor(st.status)}
                        />
                        {st.tc_number && (
                          <span className="text-[11px] font-mono text-slate-500">
                            {st.tc_number} · {formatDate(st.left_date)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setProfileStudent(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Profile & Marks
                        </button>
                        {canManage && st.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setLeftTarget(st);
                              setTcNumber(`TC-2026-0${50 + st.id}`);
                            }}
                            aria-label={`Process Left School for ${st.first_name} ${st.last_name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/80 rounded-md hover:bg-rose-100 whitespace-nowrap"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            Left School
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No student records match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Student Admission Modal */}
      <Modal
        open={admitOpen}
        onClose={() => setAdmitOpen(false)}
        title="New Student Admission"
        subtitle={`Creates Student record, links Parent account, and enrolls into Session ${activeSession.name}`}
        size="lg"
      >
        <form onSubmit={handleAdmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adm-first" className="block text-xs font-semibold text-slate-700 mb-1">
                First Name
              </label>
              <input
                id="adm-first"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="adm-last" className="block text-xs font-semibold text-slate-700 mb-1">
                Last Name
              </label>
              <input
                id="adm-last"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="adm-dob" className="block text-xs font-semibold text-slate-700 mb-1">
                Date of Birth
              </label>
              <input
                id="adm-dob"
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="adm-gender" className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender
                </label>
                <select
                  id="adm-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'other')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="adm-blood" className="block text-xs font-semibold text-slate-700 mb-1">
                  Blood Group
                </label>
                <input
                  id="adm-blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="adm-class" className="block text-xs font-semibold text-slate-700 mb-1">
                Target Class
              </label>
              <select
                id="adm-class"
                value={admitClassId}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  setAdmitClassId(cid);
                  const firstSec = data.sections.find((s) => s.school_class_id === cid);
                  if (firstSec) setAdmitSectionId(firstSec.id);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {data.school_classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-section" className="block text-xs font-semibold text-slate-700 mb-1">
                Section
              </label>
              <select
                id="adm-section"
                value={admitSectionId}
                onChange={(e) => setAdmitSectionId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {sectionsForAdmitClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name} (Room {s.room_number})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="adm-address" className="block text-xs font-semibold text-slate-700 mb-1">
              Residential Address
            </label>
            <input
              id="adm-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">Parent / Guardian Linkage</p>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setParentMode('existing')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                    parentMode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Existing Parent
                </button>
                <button
                  type="button"
                  onClick={() => setParentMode('new')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                    parentMode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Create New Parent
                </button>
              </div>
            </div>

            {parentMode === 'existing' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adm-parent-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Parent Account
                  </label>
                  <select
                    id="adm-parent-select"
                    value={existingParentId}
                    onChange={(e) => setExistingParentId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {parentsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-rel" className="block text-xs font-semibold text-slate-700 mb-1">
                    Relationship
                  </label>
                  <select
                    id="adm-rel"
                    value={relationship}
                    onChange={(e) =>
                      setRelationship(e.target.value as 'father' | 'mother' | 'guardian')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="mother">Mother</option>
                    <option value="father">Father</option>
                    <option value="guardian">Guardian</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="adm-pname" className="block text-xs font-semibold text-slate-700 mb-1">
                    Parent Full Name
                  </label>
                  <input
                    id="adm-pname"
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="adm-pemail" className="block text-xs font-semibold text-slate-700 mb-1">
                    Parent Email
                  </label>
                  <input
                    id="adm-pemail"
                    type="email"
                    required
                    value={parentEmail}
                    onChange={(e) => setParentEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="adm-pphone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    id="adm-pphone"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdmitOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAdmit}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {busyAdmit ? 'Admitting…' : 'Complete Admission'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Process Left School Modal */}
      <Modal
        open={Boolean(leftTarget)}
        onClose={() => setLeftTarget(null)}
        title="Process Student Departure (Left School)"
        subtitle={
          leftTarget
            ? `${leftTarget.first_name} ${leftTarget.last_name} · ${leftTarget.admission_no}`
            : undefined
        }
      >
        <form onSubmit={handleLeftSubmit} className="space-y-4">
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
            Marking this student as Left School immediately removes them from active class
            attendance and promotion rosters while preserving all historical enrollments and
            exam marksheets for Transfer Certificate archives.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="left-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Leaving Date
              </label>
              <input
                id="left-date"
                type="date"
                required
                value={leftDate}
                onChange={(e) => setLeftDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="left-tc" className="block text-xs font-semibold text-slate-700 mb-1">
                Transfer Certificate (TC) No
              </label>
              <input
                id="left-tc"
                required
                value={tcNumber}
                onChange={(e) => setTcNumber(e.target.value)}
                placeholder="TC-2026-045"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="left-reason" className="block text-xs font-semibold text-slate-700 mb-1">
              Reason for Leaving
            </label>
            <textarea
              id="left-reason"
              required
              rows={3}
              value={leavingReason}
              onChange={(e) => setLeavingReason(e.target.value)}
              placeholder="e.g., Family relocation to another city…"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLeftTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyLeft}
              className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
            >
              {busyLeft ? 'Saving…' : 'Confirm Left School & Issue TC'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Profile & Historical Marksheets Modal */}
      <Modal
        open={Boolean(profileStudent)}
        onClose={() => setProfileStudent(null)}
        title={
          profileStudent
            ? `${profileStudent.first_name} ${profileStudent.last_name}`
            : 'Student Record'
        }
        subtitle={
          profileStudent
            ? `Admission ${profileStudent.admission_no} · DOB ${formatDate(profileStudent.dob)}`
            : undefined
        }
        size="lg"
      >
        {profileStudent && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs">
              <div>
                <p className="text-slate-500">Status</p>
                <div className="mt-1">
                  <StatusTag
                    label={formatStatusLabel(profileStudent.status)}
                    tone={statusToneFor(profileStudent.status)}
                  />
                </div>
              </div>
              <div>
                <p className="text-slate-500">Blood Group</p>
                <p className="font-semibold text-slate-900 mt-1">{profileStudent.blood_group}</p>
              </div>
              <div>
                <p className="text-slate-500">TC Number</p>
                <p className="font-mono font-medium text-slate-900 mt-1">
                  {profileStudent.tc_number ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Leaving Date</p>
                <p className="font-medium text-slate-900 mt-1">
                  {formatDate(profileStudent.left_date)}
                </p>
              </div>
            </div>

            {profileStudent.leaving_reason && (
              <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200/80 rounded-lg p-3.5">
                <span className="font-semibold">Departure Record: </span>
                {profileStudent.leaving_reason}
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">
                Enrollment History Across Sessions
              </h3>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {data.student_enrollments
                  .filter((e) => e.student_id === profileStudent.id)
                  .sort((a, b) => b.academic_session_id - a.academic_session_id)
                  .map((e) => {
                    const sess = data.academic_sessions.find((s) => s.id === e.academic_session_id);
                    const cls = data.school_classes.find((c) => c.id === e.school_class_id);
                    const sec = data.sections.find((s) => s.id === e.section_id);
                    return (
                      <div
                        key={e.id}
                        className="px-4 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900">
                            {sess?.name}
                          </span>
                          <span className="text-slate-400 mx-2">·</span>
                          <span className="text-slate-700">
                            {cls?.name}-{sec?.name} (Roll {e.roll_number})
                          </span>
                        </div>
                        <StatusTag
                          label={formatStatusLabel(e.promotion_status)}
                          tone={statusToneFor(e.promotion_status)}
                        />
                      </div>
                    );
                  })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">
                Archived & Current Marksheets
              </h3>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {data.exam_results
                  .filter((r) => r.student_id === profileStudent.id)
                  .map((r) => {
                    const exam = data.exams.find((ex) => ex.id === r.exam_id);
                    if (!exam) return null;
                    return (
                      <div
                        key={r.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{exam.name}</p>
                          <p className="font-mono text-slate-500 mt-0.5 tabular-nums">
                            {r.total_obtained_marks}/{r.total_max_marks} ({r.percentage.toFixed(1)}%) · Grade {r.overall_grade}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setMarksheetTarget({
                              student: profileStudent,
                              exam,
                              result: r,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-md hover:bg-indigo-100"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View Marksheet
                        </button>
                      </div>
                    );
                  })}
                {data.exam_results.filter((r) => r.student_id === profileStudent.id).length === 0 && (
                  <p className="px-4 py-5 text-xs text-slate-500 text-center">
                    No evaluated exam results recorded for this student.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {marksheetTarget && (
        <MarksheetModal
          open={true}
          onClose={() => setMarksheetTarget(null)}
          student={marksheetTarget.student}
          enrollment={data.student_enrollments.find(
            (e) =>
              e.student_id === marksheetTarget.student.id &&
              e.academic_session_id === marksheetTarget.exam.academic_session_id
          )}
          schoolClass={data.school_classes.find(
            (c) => c.id === marksheetTarget.result.school_class_id
          )}
          section={data.sections.find(
            (s) => s.id === marksheetTarget.result.section_id
          )}
          session={data.academic_sessions.find(
            (s) => s.id === marksheetTarget.exam.academic_session_id
          )}
          exam={marksheetTarget.exam}
          result={marksheetTarget.result}
          marks={data.exam_marks.filter(
            (m) =>
              m.exam_id === marksheetTarget.exam.id &&
              m.student_id === marksheetTarget.student.id
          )}
          schedules={data.exam_schedules.filter(
            (sc) =>
              sc.exam_id === marksheetTarget.exam.id &&
              sc.school_class_id === marksheetTarget.result.school_class_id &&
              sc.section_id === marksheetTarget.result.section_id
          )}
          subjects={data.subjects}
          attendancePercentage={
            computeAttendanceSummary(
              data.attendances.filter((a) => a.student_id === marksheetTarget.student.id)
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
                    a.school_class_id === marksheetTarget.result.school_class_id &&
                    a.section_id === marksheetTarget.result.section_id &&
                    a.is_class_teacher
                )?.teacher_id
            )?.name ?? 'Class Teacher'
          }
        />
      )}
    </div>
  );
}
