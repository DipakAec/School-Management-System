import React from 'react';

type Tone = 'emerald' | 'amber' | 'rose' | 'indigo' | 'slate';

const TONE_MAP: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  slate: 'bg-slate-100 text-slate-700 border-slate-200/80',
};

export function StatusTag({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${TONE_MAP[tone]}`}
    >
      {label}
    </span>
  );
}

export function statusToneFor(status: string): Tone {
  switch (status) {
    case 'active':
    case 'pass':
    case 'published':
    case 'paid':
    case 'approved':
    case 'present':
    case 'promoted':
    case 'dispatched':
      return 'emerald';
    case 'pending':
    case 'submitted_for_approval':
    case 'late':
    case 'unpaid':
    case 'draft':
    case 'excused':
      return 'amber';
    case 'fail':
    case 'left':
    case 'absent':
    case 'overdue':
    case 'rejected':
    case 'detained':
    case 'suspended':
      return 'rose';
    case 'graduated':
    case 'studying':
      return 'indigo';
    default:
      return 'slate';
  }
}

export function formatStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    submitted_for_approval: 'Pending Approval',
    published: 'Published',
    draft: 'Draft',
    active: 'Active',
    left: 'Left School',
    graduated: 'Graduated',
    suspended: 'Suspended',
    pass: 'Passed',
    fail: 'Failed',
    paid: 'Paid',
    unpaid: 'Unpaid',
    overdue: 'Overdue',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    present: 'Present',
    absent: 'Absent',
    late: 'Late',
    excused: 'Excused',
    promoted: 'Promoted',
    detained: 'Retained',
    studying: 'Studying',
    dispatched: 'Dispatched',
  };
  return labels[status] ?? status;
}
