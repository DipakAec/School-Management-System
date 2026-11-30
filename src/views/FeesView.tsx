import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Receipt } from 'lucide-react';
import type { PortalBootstrapPayload } from '../domain/types';
import { formatCurrency, formatDate } from '../domain/academicRules';
import { StatusTag, statusToneFor, formatStatusLabel } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { useToast } from '../components/ToastProvider';

interface FeesViewProps {
  data: PortalBootstrapPayload;
  activeChildId: number | null;
  onRefresh: (next: PortalBootstrapPayload) => void;
}

export function FeesView({ data, activeChildId, onRefresh }: FeesViewProps) {
  const { currentUser } = data;
  const { notify } = useToast();
  const canManage = currentUser.role === 'admin' || currentUser.role === 'staff';

  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'overdue'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState<number>(data.students[0]?.id ?? 1);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('1500');
  const [dueDate, setDueDate] = useState('2026-12-20');
  const [busy, setBusy] = useState(false);

  const visibleInvoices = useMemo(() => {
    return data.fee_invoices.filter((inv) => {
      if (currentUser.role === 'parent' && activeChildId && inv.student_id !== activeChildId) {
        return false;
      }
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      return true;
    });
  }, [data.fee_invoices, currentUser.role, activeChildId, statusFilter]);

  const totalCollected = visibleInvoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.amount, 0);
  const totalOutstanding = visibleInvoices
    .filter((i) => i.status !== 'paid')
    .reduce((sum, i) => sum + i.amount, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.createFeeInvoice({
        student_id: studentId,
        title,
        amount: Number(amount),
        due_date: dueDate,
      });
      onRefresh(res.bootstrap);
      setCreateOpen(false);
      setTitle('');
      notify('Fee invoice created', 'success');
    } catch (err) {
      notify('Failed to create invoice', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkPaid = async (id: number) => {
    try {
      const res = await api.payFeeInvoice(id);
      onRefresh(res.bootstrap);
      notify('Payment recorded & receipt issued', 'success');
    } catch (err) {
      notify('Could not record payment', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Fee Invoices & Payment Receipts
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track term tuition invoices, due dates, and official receipt numbers
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Generate Invoice
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs text-slate-500">Collected Amount</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatCurrency(totalCollected)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <p className="text-xs text-slate-500">Outstanding Balance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {formatCurrency(totalOutstanding)}
          </p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">Filter by Status</p>
            <div className="flex items-center gap-1 mt-2 p-1 bg-slate-100 rounded-lg">
              {(['all', 'paid', 'unpaid', 'overdue'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                    statusFilter === s
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Student</th>
                <th className="py-3 px-4">Invoice Title</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Status / Receipt</th>
                {canManage && <th className="py-3 px-6 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleInvoices.map((inv) => {
                const st = data.students.find((s) => s.id === inv.student_id);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6">
                      <p className="font-semibold text-slate-900 text-xs">
                        {st?.first_name} {st?.last_name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {st?.admission_no}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 text-xs font-medium">
                      {inv.title}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatCurrency(inv.amount)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                      {formatDate(inv.due_date)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <StatusTag
                          label={formatStatusLabel(inv.status)}
                          tone={statusToneFor(inv.status)}
                        />
                        {inv.receipt_no && (
                          <span className="font-mono text-[11px] text-slate-500 inline-flex items-center gap-1">
                            <Receipt className="w-3 h-3" />
                            {inv.receipt_no}
                          </span>
                        )}
                      </div>
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-6 text-right">
                        {inv.status !== 'paid' ? (
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(inv.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Record Payment
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Settled</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {visibleInvoices.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className="py-10 text-center text-sm text-slate-500">
                    No fee invoices match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Fee Invoice"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="fee-student" className="block text-xs font-semibold text-slate-700 mb-1">
              Student
            </label>
            <select
              id="fee-student"
              value={studentId}
              onChange={(e) => setStudentId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {data.students
                .filter((s) => s.status === 'active')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.first_name} {s.last_name} ({s.admission_no})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label htmlFor="fee-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Invoice Description
            </label>
            <input
              id="fee-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Term 3 Tuition & Science Lab Fee"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fee-amount" className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (USD)
              </label>
              <input
                id="fee-amount"
                type="number"
                min="1"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="fee-due" className="block text-xs font-semibold text-slate-700 mb-1">
                Due Date
              </label>
              <input
                id="fee-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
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
              {busy ? 'Creating…' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
