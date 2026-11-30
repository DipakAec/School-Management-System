import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Plus,
} from 'lucide-react';
import type {
  PortalBootstrapPayload,
  PromotionAction,
  PromotionCandidate,
} from '../domain/types';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { ConfirmModal } from '../components/Modal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface PromotionWizardViewProps {
  data: PortalBootstrapPayload;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

interface DecisionDraft {
  action: PromotionAction;
  target_section_name: 'A' | 'B';
}

export function PromotionWizardView({
  data,
  onRefresh,
}: PromotionWizardViewProps) {
  const { notify } = useToast();

  const [sourceSessionId, setSourceSessionId] = useState<number>(data.activeSession.id);
  const [sourceClassId, setSourceClassId] = useState<number>(10);
  const [sourceSectionId, setSourceSectionId] = useState<number>(19);
  const [targetSessionId, setTargetSessionId] = useState<number>(() => {
    const other = data.academic_sessions.find((s) => s.id !== data.activeSession.id);
    return other?.id ?? 0;
  });

  const [candidates, setCandidates] = useState<PromotionCandidate[]>([]);
  const [examName, setExamName] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [decisions, setDecisions] = useState<Record<number, DecisionDraft>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [lastSummary, setLastSummary] = useState<{
    promoted: number;
    graduated: number;
    retained: number;
  } | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);

  const sectionsForSourceClass = useMemo(
    () => data.sections.filter((s) => s.school_class_id === sourceClassId),
    [data.sections, sourceClassId]
  );

  const has2027Session = useMemo(
    () => data.academic_sessions.some((s) => s.name === '2027-2028'),
    [data.academic_sessions]
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingPreview(true);
      try {
        const res = await api.previewPromotions(
          sourceSessionId,
          sourceClassId,
          sourceSectionId
        );
        if (cancelled) return;
        setCandidates(res.candidates);
        setExamName(res.examName);
        const initial: Record<number, DecisionDraft> = {};
        for (const c of res.candidates) {
          initial[c.student_id] = {
            action: c.recommended_action,
            target_section_name: 'A',
          };
        }
        setDecisions(initial);
      } catch (err) {
        if (!cancelled) {
          notify('Failed to load promotion roster', 'error', err instanceof Error ? err.message : undefined);
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [sourceSessionId, sourceClassId, sourceSectionId, data.student_enrollments]);

  const handleQuickCreateNextSession = async () => {
    setCreatingSession(true);
    try {
      const res = await api.createSession({
        name: '2027-2028',
        start_date: '2027-04-01',
        end_date: '2028-03-31',
        is_active: false,
      });
      onRefresh(res.bootstrap);
      const created = res.bootstrap.academic_sessions.find((s) => s.name === '2027-2028');
      if (created) setTargetSessionId(created.id);
      notify('Academic Session 2027-2028 created', 'success', 'Selected as target session for year-end promotion.');
    } catch (err) {
      notify('Unable to create session', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingSession(false);
    }
  };

  const counts = useMemo(() => {
    let promote = 0;
    let graduate = 0;
    let retain = 0;
    candidates.forEach((c) => {
      const act = decisions[c.student_id]?.action ?? c.recommended_action;
      if (act === 'promote') promote++;
      else if (act === 'graduate') graduate++;
      else retain++;
    });
    return { promote, graduate, retain };
  }, [candidates, decisions]);

  const handleExecute = async () => {
    setExecuting(true);
    try {
      const payload = {
        source_session_id: sourceSessionId,
        target_session_id: targetSessionId,
        decisions: candidates.map((c) => {
          const dec = decisions[c.student_id] ?? {
            action: c.recommended_action,
            target_section_name: 'A' as const,
          };
          const sourceCls = data.school_classes.find((cl) => cl.id === sourceClassId);
          const nextCls = data.school_classes.find(
            (cl) => cl.numeric_level === (sourceCls?.numeric_level ?? 0) + 1
          );
          return {
            student_id: c.student_id,
            enrollment_id: c.enrollment_id,
            action: dec.action,
            target_class_id:
              dec.action === 'promote'
                ? (nextCls?.id ?? sourceClassId)
                : dec.action === 'retain'
                  ? sourceClassId
                  : null,
            target_section_name: dec.target_section_name,
          };
        }),
      };

      const res = await api.executePromotions(payload);
      onRefresh(res.bootstrap);
      setLastSummary(res.summary);
      setConfirmOpen(false);
      notify(
        'Year-end promotion transaction completed',
        'success',
        `${res.summary.promoted} promoted · ${res.summary.graduated} graduated · ${res.summary.retained} retained.`
      );
    } catch (err) {
      notify('Promotion failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setExecuting(false);
    }
  };

  const sourceCls = data.school_classes.find((c) => c.id === sourceClassId);
  const nextCls = data.school_classes.find(
    (c) => c.numeric_level === (sourceCls?.numeric_level ?? 0) + 1
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Annual Year-End Student Promotion Wizard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automatically promotes passing students to numeric_level + 1, graduates Class 10 seniors, and retains failures in an atomic transaction
          </p>
        </div>
        {!has2027Session && data.currentUser.role === 'admin' && (
          <button
            type="button"
            disabled={creatingSession}
            onClick={handleQuickCreateNextSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-lg hover:bg-indigo-100 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {creatingSession ? 'Creating…' : 'Create Session 2027-2028'}
          </button>
        )}
      </div>

      {/* Step 1: Source & Target Selection */}
      <section className="bg-white border border-slate-200/80 rounded-xl p-5">
        <p className="text-xs font-semibold text-slate-700 mb-3">
          01. Select Source Cohort & Target Academic Session
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="promo-src-session" className="block text-xs text-slate-500 mb-1">
              Source Session
            </label>
            <select
              id="promo-src-session"
              value={sourceSessionId}
              onChange={(e) => setSourceSessionId(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
            >
              {data.academic_sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.is_active ? '(Active)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="promo-src-class" className="block text-xs text-slate-500 mb-1">
              Source Class
            </label>
            <select
              id="promo-src-class"
              value={sourceClassId}
              onChange={(e) => {
                const cid = Number(e.target.value);
                setSourceClassId(cid);
                const firstSec = data.sections.find((s) => s.school_class_id === cid);
                if (firstSec) setSourceSectionId(firstSec.id);
              }}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
            >
              {data.school_classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Level {c.numeric_level})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="promo-src-sec" className="block text-xs text-slate-500 mb-1">
              Source Section
            </label>
            <select
              id="promo-src-sec"
              value={sourceSectionId}
              onChange={(e) => setSourceSectionId(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
            >
              {sectionsForSourceClass.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="promo-target-session" className="block text-xs text-slate-500 mb-1">
              Target Session
            </label>
            <select
              id="promo-target-session"
              value={targetSessionId}
              onChange={(e) => setTargetSessionId(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg"
            >
              {data.academic_sessions
                .filter((s) => s.id !== sourceSessionId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>

      {lastSummary && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-4 flex items-center gap-3 text-sm text-emerald-900">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            Promotion transaction completed: <strong>{lastSummary.promoted} promoted</strong>,{' '}
            <strong>{lastSummary.graduated} graduated</strong>, and{' '}
            <strong>{lastSummary.retained} retained</strong>. Historical enrollments were preserved untouched.
          </span>
        </div>
      )}

      {/* Step 2: Review Candidates & Overrides */}
      <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              02. Auto-Upgrade Recommendations ({candidates.length} Active Students)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluated against {examName ?? 'Final Examination'} · {counts.promote} Promote ·{' '}
              {counts.graduate} Graduate · {counts.retain} Retain
            </p>
          </div>

          <button
            type="button"
            disabled={candidates.length === 0 || !targetSessionId || sourceSessionId === targetSessionId}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4" />
            Execute Year-End Promotion
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Roll / Student</th>
                <th className="py-3 px-4">Final Result</th>
                <th className="py-3 px-4 text-right">Attendance</th>
                <th className="py-3 px-4">Decision (Override Allowed)</th>
                <th className="py-3 px-6">Target Placement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loadingPreview &&
                candidates.map((c) => {
                  const dec = decisions[c.student_id] ?? {
                    action: c.recommended_action,
                    target_section_name: 'A' as const,
                  };
                  return (
                    <tr key={c.student_id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-slate-900">{c.student_name}</p>
                        <p className="font-mono text-xs text-slate-500">
                          Roll {c.roll_number} · {c.admission_no}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <StatusTag
                            label={
                              c.exam_status === 'no_result'
                                ? 'No Result'
                                : formatStatusLabel(c.exam_status)
                            }
                            tone={statusToneFor(c.exam_status)}
                          />
                          {c.percentage !== null && (
                            <span className="font-mono text-xs text-slate-600 tabular-nums">
                              {c.percentage.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {c.attendance_percentage.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Promotion decision for ${c.student_name}`}
                          value={dec.action}
                          onChange={(e) =>
                            setDecisions((prev) => ({
                              ...prev,
                              [c.student_id]: {
                                ...dec,
                                action: e.target.value as PromotionAction,
                              },
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md"
                        >
                          {nextCls && (
                            <option value="promote">
                              Promote to {nextCls.name}
                            </option>
                          )}
                          <option value="graduate">Mark as Graduated (Passed Out)</option>
                          <option value="retain">
                            Retain in {sourceCls?.name}
                          </option>
                        </select>
                      </td>
                      <td className="py-3.5 px-6 text-xs">
                        {dec.action === 'graduate' ? (
                          <span className="text-indigo-700 font-medium">
                            Alumni Archive (Graduated)
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-medium text-slate-800">
                              {dec.action === 'promote'
                                ? nextCls?.name ?? sourceCls?.name
                                : sourceCls?.name}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <select
                              aria-label={`Target section for ${c.student_name}`}
                              value={dec.target_section_name}
                              onChange={(e) =>
                                setDecisions((prev) => ({
                                  ...prev,
                                  [c.student_id]: {
                                    ...dec,
                                    target_section_name: e.target.value as 'A' | 'B',
                                  },
                                }))
                              }
                              className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-slate-50"
                            >
                              <option value="A">Section A</option>
                              <option value="B">Section B</option>
                            </select>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              {!loadingPreview && candidates.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No active students enrolled in this class and section for the selected source session.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleExecute}
        busy={executing}
        title="Execute Year-End Student Promotion?"
        description={`This atomic transaction will process ${candidates.length} students (${counts.promote} promoted, ${counts.graduate} graduated, ${counts.retain} retained) and create new enrollments in the target session without overwriting historical records.`}
        confirmLabel="Confirm & Execute Promotion"
      />
    </div>
  );
}
