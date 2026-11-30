import React, { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { NoticeAudience, PortalBootstrapPayload } from '../domain/types';
import { formatDate } from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

// ============================================================================
// 1. STUDENT LEAVE REQUESTS VIEW
// ============================================================================
export function LeavesView({
  data,
  activeChildId,
  onRefresh,
}: {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onRefresh: (next: PortalBootstrapPayload) => void;
}) {
  const { currentUser } = data;
  const { notify } = useToast();
  const canReview = ['admin', 'principal', 'teacher'].includes(currentUser.role);

  const [createOpen, setCreateOpen] = useState(false);
  const [fromDate, setFromDate] = useState('2026-12-09');
  const [toDate, setToDate] = useState('2026-12-10');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const activeChild =
    currentUser.role === 'parent'
      ? data.students.find((s) => s.id === activeChildId) ?? data.students[0]
      : null;

  const visibleLeaves = useMemo(() => {
    return data.leave_requests.filter((lr) => {
      if (currentUser.role === 'parent' && activeChild) {
        return lr.student_id === activeChild.id;
      }
      return true;
    });
  }, [data.leave_requests, currentUser.role, activeChild]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    setBusy(true);
    try {
      const res = await api.submitLeaveRequest({
        student_id: activeChild.id,
        from_date: fromDate,
        to_date: toDate,
        reason,
      });
      onRefresh(res.bootstrap);
      setCreateOpen(false);
      setReason('');
      notify('Leave request submitted', 'success');
    } catch (err) {
      notify('Submission failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id: number, status: 'approved' | 'rejected') => {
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Leave Requests
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentUser.role === 'parent'
              ? `Leave history and requests for ${activeChild?.first_name ?? 'your child'}`
              : 'Parent-submitted absence requests awaiting Class Teacher or Principal approval'}
          </p>
        </div>
        {currentUser.role === 'parent' && activeChild && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Submit Leave Request
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-100">
        {visibleLeaves.map((lr) => {
          const st = data.students.find((s) => s.id === lr.student_id);
          const parent = data.users.find((u) => u.id === lr.parent_id);
          const reviewer = data.users.find((u) => u.id === lr.reviewed_by);
          return (
            <div
              key={lr.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-semibold text-sm text-slate-900">
                    {st?.first_name} {st?.last_name}
                  </span>
                  <StatusTag
                    label={formatStatusLabel(lr.status)}
                    tone={statusToneFor(lr.status)}
                  />
                  <span className="font-mono text-xs text-slate-500">
                    {formatDate(lr.from_date)} → {formatDate(lr.to_date)}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{lr.reason}</p>
                <p className="text-xs text-slate-400">
                  Submitted by {parent?.name ?? 'Parent'}
                  {reviewer ? ` · Reviewed by ${reviewer.name}` : ''}
                </p>
              </div>

              {canReview && lr.status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReview(lr.id, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(lr.id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {visibleLeaves.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">
            No leave requests recorded.
          </p>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit Student Leave Request"
        subtitle={
          activeChild ? `${activeChild.first_name} ${activeChild.last_name}` : undefined
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lv-from" className="block text-xs font-semibold text-slate-700 mb-1">
                From Date
              </label>
              <input
                id="lv-from"
                type="date"
                required
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="lv-to" className="block text-xs font-semibold text-slate-700 mb-1">
                To Date
              </label>
              <input
                id="lv-to"
                type="date"
                required
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="lv-reason" className="block text-xs font-semibold text-slate-700 mb-1">
              Reason for Leave
            </label>
            <textarea
              id="lv-reason"
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {busy ? 'Submitting…' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 2. SCHOOL NOTICES VIEW
// ============================================================================
export function NoticesView({
  data,
  onRefresh,
}: {
  data: PortalBootstrapPayload;
  onRefresh: (next: PortalBootstrapPayload) => void;
}) {
  const { currentUser } = data;
  const { notify } = useToast();
  const canPublish = currentUser.role !== 'parent';

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState<NoticeAudience>('all');
  const [classId, setClassId] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.publishNotice({
        title,
        content,
        target_audience: audience,
        school_class_id: classId ? Number(classId) : null,
      });
      onRefresh(res.bootstrap);
      setOpen(false);
      setTitle('');
      setContent('');
      notify('School notice published', 'success');
    } catch (err) {
      notify('Unable to publish notice', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            School Notices & Circulars
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Official announcements targeted to families, faculty, and administrative staff
          </p>
        </div>
        {canPublish && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Publish Notice
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-100">
        {data.notices.map((n) => {
          const author = data.users.find((u) => u.id === n.published_by);
          const cls = data.school_classes.find((c) => c.id === n.school_class_id);
          return (
            <article key={n.id} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Audience: <strong className="capitalize text-slate-700">{n.target_audience}</strong>
                  {cls ? ` · ${cls.name}` : ''} · Published by {author?.name ?? 'Office'}
                </span>
                <time className="font-mono">{formatDate(n.published_at)}</time>
              </div>
              <h2 className="text-base font-semibold text-slate-900 mt-1.5">{n.title}</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{n.content}</p>
            </article>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Publish School Notice">
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label htmlFor="nt-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Headline
            </label>
            <input
              id="nt-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nt-aud" className="block text-xs font-semibold text-slate-700 mb-1">
                Target Audience
              </label>
              <select
                id="nt-aud"
                value={audience}
                onChange={(e) => setAudience(e.target.value as NoticeAudience)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="all">All Community</option>
                <option value="parents">Parents</option>
                <option value="teachers">Teachers</option>
                <option value="staff">Office Staff</option>
              </select>
            </div>
            <div>
              <label htmlFor="nt-cls" className="block text-xs font-semibold text-slate-700 mb-1">
                Specific Class (Optional)
              </label>
              <select
                id="nt-cls"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="">All Classes</option>
                {data.school_classes.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="nt-body" className="block text-xs font-semibold text-slate-700 mb-1">
              Notice Content
            </label>
            <textarea
              id="nt-body"
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {busy ? 'Publishing…' : 'Publish Notice'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 3. ACADEMICS SETUP & ALLOCATIONS VIEW (ADMIN)
// ============================================================================
export function AcademicsSetupView({
  data,
  onRefresh,
}: {
  data: PortalBootstrapPayload;
  onRefresh: (next: PortalBootstrapPayload) => void;
}) {
  const { notify } = useToast();

  const [allocClassId, setAllocClassId] = useState<number>(5);
  const [allocSectionId, setAllocSectionId] = useState<number>(9);
  const [allocSubjectId, setAllocSubjectId] = useState<number>(1);
  const [allocTeacherId, setAllocTeacherId] = useState<number>(3);
  const [isClassTeacher, setIsClassTeacher] = useState<boolean>(false);
  const [busyAlloc, setBusyAlloc] = useState(false);

  const teachers = useMemo(
    () => data.users.filter((u) => u.role === 'teacher'),
    [data.users]
  );

  const sectionsForClass = useMemo(
    () => data.sections.filter((s) => s.school_class_id === allocClassId),
    [data.sections, allocClassId]
  );

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAlloc(true);
    try {
      const res = await api.saveAllocation({
        school_class_id: allocClassId,
        section_id: allocSectionId,
        subject_id: allocSubjectId,
        teacher_id: allocTeacherId,
        is_class_teacher: isClassTeacher,
      });
      onRefresh(res.bootstrap);
      notify('Faculty allocation saved', 'success');
    } catch (err) {
      notify('Allocation failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyAlloc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Academics Setup & Faculty Allocations
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage academic sessions, grade structure (Classes 1–10), subjects, and Class Teacher assignments
        </p>
      </div>

      {/* Sessions & Subjects Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">Academic Sessions</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data.academic_sessions.map((s) => (
              <div key={s.id} className="px-6 py-3.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-mono font-semibold text-slate-900">{s.name}</p>
                  <p className="text-slate-500 mt-0.5">
                    {formatDate(s.start_date)} – {formatDate(s.end_date)}
                  </p>
                </div>
                <StatusTag
                  label={s.is_active ? 'Active Session' : 'Archived / Planned'}
                  tone={s.is_active ? 'emerald' : 'slate'}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80">
            <h2 className="text-base font-semibold text-slate-900">Curriculum Subjects</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data.subjects.map((sub) => (
              <div key={sub.id} className="px-6 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{sub.name}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="font-mono text-slate-500">{sub.code}</span>
                </div>
                <span className="capitalize text-slate-500">{sub.type}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Teacher-Subject Allocation Form & Table */}
      <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80">
          <h2 className="text-base font-semibold text-slate-900">
            Teacher-Subject & Class Teacher Allocations (Session {data.activeSession.name})
          </h2>
        </div>

        <form
          onSubmit={handleSaveAllocation}
          className="p-5 border-b border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label htmlFor="al-cls" className="block text-xs text-slate-600 mb-1">
              Class
            </label>
            <select
              id="al-cls"
              value={allocClassId}
              onChange={(e) => {
                const cid = Number(e.target.value);
                setAllocClassId(cid);
                const first = data.sections.find((s) => s.school_class_id === cid);
                if (first) setAllocSectionId(first.id);
              }}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {data.school_classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="al-sec" className="block text-xs text-slate-600 mb-1">
              Section
            </label>
            <select
              id="al-sec"
              value={allocSectionId}
              onChange={(e) => setAllocSectionId(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {sectionsForClass.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="al-subj" className="block text-xs text-slate-600 mb-1">
              Subject
            </label>
            <select
              id="al-subj"
              value={allocSubjectId}
              onChange={(e) => setAllocSubjectId(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="al-teacher" className="block text-xs text-slate-600 mb-1">
              Teacher
            </label>
            <select
              id="al-teacher"
              value={allocTeacherId}
              onChange={(e) => setAllocTeacherId(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 py-2">
            <input
              type="checkbox"
              checked={isClassTeacher}
              onChange={(e) => setIsClassTeacher(e.target.checked)}
              className="w-4 h-4 accent-indigo-600"
            />
            Class Teacher
          </label>
          <button
            type="submit"
            disabled={busyAlloc}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {busyAlloc ? 'Saving…' : 'Assign'}
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Class & Section</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Assigned Teacher</th>
                <th className="py-3 px-6 text-right">Designation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.class_subject_teacher.map((a) => {
                const cls = data.school_classes.find((c) => c.id === a.school_class_id);
                const sec = data.sections.find((s) => s.id === a.section_id);
                const subj = data.subjects.find((s) => s.id === a.subject_id);
                const teacher = data.users.find((u) => u.id === a.teacher_id);
                return (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-semibold text-slate-900 text-xs">
                      {cls?.name}-{sec?.name}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{subj?.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-900 font-medium">
                      {teacher?.name}
                    </td>
                    <td className="py-3 px-6 text-right">
                      {a.is_class_teacher ? (
                        <StatusTag label="Class Teacher" tone="indigo" />
                      ) : (
                        <span className="text-xs text-slate-400">Subject Teacher</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
