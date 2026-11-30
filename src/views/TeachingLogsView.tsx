import React, { useMemo, useState } from 'react';
import { Paperclip, Plus } from 'lucide-react';
import type { PortalBootstrapPayload } from '../domain/types';
import { formatDate } from '../domain/academicRules';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface TeachingLogsViewProps {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

export function TeachingLogsView({
  data,
  activeChildId,
  onRefresh,
}: TeachingLogsViewProps) {
  const { currentUser, activeSession } = data;
  const { notify } = useToast();
  const canCreate = ['admin', 'principal', 'teacher'].includes(currentUser.role);

  const parentChildEnrollment = useMemo(() => {
    if (currentUser.role !== 'parent') return null;
    const targetId = activeChildId ?? data.students[0]?.id;
    return (
      data.student_enrollments.find(
        (e) => e.student_id === targetId && e.academic_session_id === activeSession.id
      ) ?? null
    );
  }, [currentUser.role, activeChildId, data.students, data.student_enrollments, activeSession.id]);

  const myTeacherAllocations = useMemo(
    () =>
      data.class_subject_teacher.filter(
        (a) =>
          a.academic_session_id === activeSession.id &&
          (currentUser.role !== 'teacher' || a.teacher_id === currentUser.id)
      ),
    [data.class_subject_teacher, activeSession.id, currentUser]
  );

  const classTeacherAlloc = useMemo(
    () =>
      data.class_subject_teacher.find(
        (a) =>
          a.academic_session_id === activeSession.id &&
          a.teacher_id === currentUser.id &&
          a.is_class_teacher
      ),
    [data.class_subject_teacher, activeSession.id, currentUser.id]
  );

  const [classFilter, setClassFilter] = useState<string>(() =>
    classTeacherAlloc ? String(classTeacherAlloc.school_class_id) : 'all'
  );
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const defaultAlloc = myTeacherAllocations[0];
  const [selectedAllocKey, setSelectedAllocKey] = useState<string>(
    defaultAlloc
      ? `${defaultAlloc.school_class_id}-${defaultAlloc.section_id}-${defaultAlloc.subject_id}`
      : '5-9-1'
  );
  const [teachingDate, setTeachingDate] = useState('2026-11-29');
  const [topicTaught, setTopicTaught] = useState('');
  const [classworkSummary, setClassworkSummary] = useState('');
  const [homeworkAssigned, setHomeworkAssigned] = useState('');
  const [attachmentPath, setAttachmentPath] = useState('');
  const [busy, setBusy] = useState(false);

  const filteredLogs = useMemo(() => {
    return data.daily_teaching_logs
      .filter((log) => {
        if (currentUser.role === 'parent' && parentChildEnrollment) {
          if (
            log.school_class_id !== parentChildEnrollment.school_class_id ||
            log.section_id !== parentChildEnrollment.section_id
          ) {
            return false;
          }
        } else if (classFilter !== 'all' && String(log.school_class_id) !== classFilter) {
          return false;
        }
        if (subjectFilter !== 'all' && String(log.subject_id) !== subjectFilter) {
          return false;
        }
        if (dateFilter && log.teaching_date !== dateFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.teaching_date.localeCompare(a.teaching_date) || b.id - a.id);
  }, [data.daily_teaching_logs, currentUser.role, parentChildEnrollment, classFilter, subjectFilter, dateFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const [cid, sid, subjid] = selectedAllocKey.split('-').map(Number);
    setBusy(true);
    try {
      const res = await api.createTeachingLog({
        school_class_id: cid,
        section_id: sid,
        subject_id: subjid,
        teaching_date: teachingDate,
        topic_taught: topicTaught,
        classwork_summary: classworkSummary,
        homework_assigned: homeworkAssigned || undefined,
        attachment_path: attachmentPath || undefined,
      });
      onRefresh(res.bootstrap);
      setCreateOpen(false);
      setTopicTaught('');
      setClassworkSummary('');
      setHomeworkAssigned('');
      setAttachmentPath('');
      notify('Teaching log published', 'success', 'Visible immediately to Class Teacher and linked Parents.');
    } catch (err) {
      notify('Unable to save teaching log', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daily Classwork & Homework Diary
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentUser.role === 'parent'
              ? 'Daily lessons taught and homework due for your active child'
              : 'Subject-wise teaching logs visible to Class Teachers, leadership, and parents'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Daily Teaching
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-wrap items-center gap-3">
        {currentUser.role !== 'parent' && (
          <select
            aria-label="Filter logs by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All Classes</option>
            {[3, 5, 8, 10].map((n) => (
              <option key={n} value={String(n)}>
                Class {n}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter logs by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
        >
          <option value="all">All Subjects</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="Filter logs by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
        />

        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 px-2"
          >
            Clear date
          </button>
        )}

        <span className="ml-auto text-xs font-mono text-slate-500">
          {filteredLogs.length} entries
        </span>
      </div>

      {/* Diary Feed */}
      <div className="bg-white border border-slate-200/80 rounded-xl divide-y divide-slate-200/80">
        {filteredLogs.slice(0, 30).map((log) => {
          const cls = data.school_classes.find((c) => c.id === log.school_class_id);
          const sec = data.sections.find((s) => s.id === log.section_id);
          const subj = data.subjects.find((s) => s.id === log.subject_id);
          const teacher = data.users.find((u) => u.id === log.teacher_id);

          return (
            <article key={log.id} className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-indigo-700">{subj?.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">
                    {cls?.name}-{sec?.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{teacher?.name}</span>
                </div>
                <time className="font-mono text-slate-500">
                  {formatDate(log.teaching_date)}
                </time>
              </div>

              <h2 className="text-base font-semibold text-slate-900 mt-1.5">
                {log.topic_taught}
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                {log.classwork_summary}
              </p>

              <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {log.homework_assigned ? (
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2 flex-1">
                    <span className="font-semibold text-slate-900">Homework Due: </span>
                    {log.homework_assigned}
                  </p>
                ) : (
                  <span className="text-xs text-slate-400">No homework assigned</span>
                )}

                {log.attachment_path && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono text-indigo-700 whitespace-nowrap">
                    <Paperclip className="w-3.5 h-3.5" />
                    {log.attachment_path.split('/').pop()}
                  </span>
                )}
              </div>
            </article>
          );
        })}

        {filteredLogs.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-500">
            No teaching logs found for the selected filters.
          </div>
        )}
      </div>

      {/* Create Teaching Log Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Daily Classwork & Homework"
        subtitle="Record today's lesson summary and homework assignment"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="log-alloc" className="block text-xs font-semibold text-slate-700 mb-1">
                Class, Section & Subject
              </label>
              <select
                id="log-alloc"
                value={selectedAllocKey}
                onChange={(e) => setSelectedAllocKey(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {myTeacherAllocations.map((a) => {
                  const cls = data.school_classes.find((c) => c.id === a.school_class_id);
                  const sec = data.sections.find((s) => s.id === a.section_id);
                  const subj = data.subjects.find((s) => s.id === a.subject_id);
                  const key = `${a.school_class_id}-${a.section_id}-${a.subject_id}`;
                  return (
                    <option key={a.id} value={key}>
                      {cls?.name}-{sec?.name} · {subj?.name}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="log-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Teaching Date
              </label>
              <input
                id="log-date"
                type="date"
                required
                value={teachingDate}
                onChange={(e) => setTeachingDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="log-topic" className="block text-xs font-semibold text-slate-700 mb-1">
              Topic Taught
            </label>
            <input
              id="log-topic"
              required
              value={topicTaught}
              onChange={(e) => setTopicTaught(e.target.value)}
              placeholder="e.g., Decimals & Place Value Equivalence"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="log-cw" className="block text-xs font-semibold text-slate-700 mb-1">
              Classwork Summary
            </label>
            <textarea
              id="log-cw"
              required
              rows={3}
              value={classworkSummary}
              onChange={(e) => setClassworkSummary(e.target.value)}
              placeholder="Summarize key explanations, worked examples, or lab activities…"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="log-hw" className="block text-xs font-semibold text-slate-700 mb-1">
              Homework Assigned (Optional)
            </label>
            <textarea
              id="log-hw"
              rows={2}
              value={homeworkAssigned}
              onChange={(e) => setHomeworkAssigned(e.target.value)}
              placeholder="e.g., Exercise 7.3 Questions 1–8 due tomorrow"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="log-attach" className="block text-xs font-semibold text-slate-700 mb-1">
              Worksheet / Attachment Reference (Optional)
            </label>
            <input
              id="log-attach"
              value={attachmentPath}
              onChange={(e) => setAttachmentPath(e.target.value)}
              placeholder="e.g., worksheets/decimals_practice_sheet.pdf"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {busy ? 'Publishing…' : 'Publish Teaching Log'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
