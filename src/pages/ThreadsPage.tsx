import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { THREAD_TYPES, THREAD_UNITS, type ThreadPurchase, type ThreadUnit } from '../types';
import { calculateDue, calculateThreadTotal } from '../utils/calculations';
import { formatDateBD, formatTaka, getTodayIso } from '../utils/formatters';

type ThreadFilter = 'all' | 'due' | 'paid';

interface ThreadsPageProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

export function ThreadsPage({ autoOpenNew, onAutoOpenHandled }: ThreadsPageProps) {
  const { isOwner } = useAuth();
  const {
    loadingData,
    selectedMonth,
    monthThreads,
    knownSuppliers,
    addThread,
    updateThread,
    paySupplierDue,
    deleteThread,
  } = useData();
  const { showToast } = useToast();

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ThreadPurchase | null>(null);
  const [date, setDate] = useState(() => {
    const today = getTodayIso();
    return today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`;
  });

  useEffect(() => {
    const today = getTodayIso();
    setDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
  }, [selectedMonth]);

  useEffect(() => {
    if (autoOpenNew) {
      setEditingEntry(null);
      setNewModalOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpenNew, onAutoOpenHandled]);

  const [supplierName, setSupplierName] = useState('');
  const [threadType, setThreadType] = useState(THREAD_TYPES[0]);
  const [colorCode, setColorCode] = useState('');
  const [unit, setUnit] = useState<ThreadUnit>('কোন');
  const [quantity, setQuantity] = useState('');
  const [unitRate, setUnitRate] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [filterStatus, setFilterStatus] = useState<ThreadFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [payingEntry, setPayingEntry] = useState<ThreadPurchase | null>(null);
  const [payInput, setPayInput] = useState('');
  const [payingBusy, setPayingBusy] = useState(false);

  const [deletingEntry, setDeletingEntry] = useState<ThreadPurchase | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const totalCost = useMemo(
    () => calculateThreadTotal(Number(quantity) || 0, Number(unitRate) || 0),
    [quantity, unitRate]
  );
  const paidNum = Math.max(0, Math.round(Number(paidAmount) || 0));
  const previewDue = calculateDue(totalCost, paidNum);

  const totals = useMemo(() => {
    const cost = monthThreads.reduce((s, t) => s + t.totalCost, 0);
    const paid = monthThreads.reduce((s, t) => s + t.paidAmount, 0);
    const due = monthThreads.reduce((s, t) => s + t.dueAmount, 0);
    return { cost, paid, due };
  }, [monthThreads]);

  const filteredThreads = useMemo(() => {
    return monthThreads.filter((item) => {
      if (filterStatus === 'due' && item.dueAmount <= 0) return false;
      if (filterStatus === 'paid' && item.dueAmount > 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.supplierName.toLowerCase().includes(q) ||
          item.threadType.toLowerCase().includes(q) ||
          item.colorCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [monthThreads, filterStatus, searchQuery]);

  const openNewThreadModal = () => {
    const today = getTodayIso();
    setEditingEntry(null);
    setDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
    setSupplierName('');
    setThreadType(THREAD_TYPES[0]);
    setColorCode('');
    setUnit('কোন');
    setQuantity('');
    setUnitRate('');
    setPaidAmount('');
    setNewModalOpen(true);
  };

  const openEditThreadModal = (entry: ThreadPurchase) => {
    setEditingEntry(entry);
    setDate(entry.date);
    setSupplierName(entry.supplierName);
    setThreadType(entry.threadType);
    setColorCode(entry.colorCode);
    setUnit(entry.unit);
    setQuantity(String(entry.quantity));
    setUnitRate(String(entry.unitRate));
    setPaidAmount(String(entry.paidAmount));
    setNewModalOpen(true);
  };

  const handleSaveThread = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity) || 0;
    const rateNum = Number(unitRate) || 0;

    if (!supplierName.trim()) {
      showToast('সাপ্লায়ারের নাম লিখুন।', 'error');
      return;
    }
    if (qtyNum <= 0 || rateNum <= 0) {
      showToast('পরিমাণ এবং একক দর ০ এর বেশি হতে হবে।', 'error');
      return;
    }
    if (paidNum > totalCost) {
      showToast('পরিশোধিত টাকা মোট খরচের চেয়ে বেশি হতে পারবে না।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        date,
        supplierName: supplierName.trim(),
        threadType,
        colorCode: colorCode.trim(),
        unit,
        quantity: qtyNum,
        unitRate: rateNum,
        totalCost,
        paidAmount: paidNum,
      };
      if (editingEntry) {
        await updateThread(editingEntry.id, payload);
        showToast('সুতো ক্রয়ের তথ্য আপডেট হয়েছে।');
      } else {
        await addThread(payload);
        showToast('সুতো ক্রয় সংরক্ষিত হয়েছে।');
      }
      setEditingEntry(null);
      setSupplierName('');
      setColorCode('');
      setQuantity('');
      setUnitRate('');
      setPaidAmount('');
      setNewModalOpen(false);
    } catch {
      showToast('সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openPayDueModal = (entry: ThreadPurchase) => {
    setPayingEntry(entry);
    setPayInput(String(entry.dueAmount));
  };

  const handlePayDueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingEntry) return;
    const amt = Math.round(Number(payInput) || 0);
    if (amt <= 0 || amt > payingEntry.dueAmount) {
      showToast('সঠিক পরিমাণ লিখুন।', 'error');
      return;
    }

    setPayingBusy(true);
    try {
      await paySupplierDue(payingEntry, amt);
      setPayingEntry(null);
      showToast(`${formatTaka(amt)} বাকি পরিশোধ হয়েছে।`);
    } catch {
      showToast('বাকি পরিশোধ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setPayingBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setDeletingBusy(true);
    try {
      await deleteThread(deletingEntry.id);
      setDeletingEntry(null);
      showToast('এন্ট্রি মুছে ফেলা হয়েছে।');
    } catch {
      showToast('মুছে ফেলতে সমস্যা হয়েছে।', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Summary Strip */}
      <div className="bg-white border border-slate-200/90 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">মোট ক্রয়</p>
          <p className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">
            {formatTaka(totals.cost)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">নগদ পরিশোধ</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatTaka(totals.paid)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">সাপ্লায়ার বাকি</p>
          <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
            {formatTaka(totals.due)}
          </p>
        </div>
      </div>

      {/* Toolbar & Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="সাপ্লায়ার বা সুতো খুঁজুন..."
                aria-label="সুতো ক্রয় অনুসন্ধান"
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg self-start">
              {(
                [
                  { id: 'all', label: 'সব ক্রয়' },
                  { id: 'due', label: 'বাকি আছে' },
                  { id: 'paid', label: 'পরিশোধিত' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterStatus === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={openNewThreadModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            সুতো ক্রয়
          </button>
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={4} />
          </div>
        ) : filteredThreads.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো সুতো বা কাঁচামাল ক্রয় পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">তারিখ</th>
                  <th className="py-2.5 px-4 font-medium">সাপ্লায়ার ও ধরন</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">পরিমাণ</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">মোট</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">পরিশোধ</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">বাকি</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredThreads.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateBD(item.date)}
                    </td>
                    <td className="py-3 px-4 min-w-[190px]">
                      <p className="font-medium text-slate-900">{item.supplierName}</p>
                      <p className="text-xs text-slate-400">
                        {item.threadType}
                        {item.colorCode ? ` · ${item.colorCode}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {item.quantity} {item.unit} × {formatTaka(item.unitRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatTaka(item.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right text-indigo-700 font-medium tabular-nums whitespace-nowrap">
                      {formatTaka(item.paidAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                      <span className={item.dueAmount > 0 ? 'text-amber-600' : 'text-slate-300'}>
                        {formatTaka(item.dueAmount)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {item.dueAmount > 0 ? (
                          <button
                            type="button"
                            onClick={() => openPayDueModal(item)}
                            aria-label={`${item.supplierName} বাকি পরিশোধ`}
                            className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors"
                          >
                            বাকি পরিশোধ
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700 font-medium px-1.5">
                            পরিশোধিত
                          </span>
                        )}
                        {isOwner && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditThreadModal(item)}
                              aria-label={`${item.supplierName} এন্ট্রি এডিট`}
                              title="এডিট"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingEntry(item)}
                              aria-label={`${item.supplierName} এন্ট্রি মুছুন`}
                              title="মুছুন"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* New / Edit Thread Purchase Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => {
          setNewModalOpen(false);
          setEditingEntry(null);
        }}
        title={editingEntry ? 'সুতো ক্রয় এডিট' : 'নতুন সুতো ও কাঁচামাল ক্রয়'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveThread} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="thr-date" className="block text-xs font-medium text-slate-700 mb-1">
                তারিখ
              </label>
              <input
                id="thr-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label htmlFor="thr-supplier" className="block text-xs font-medium text-slate-700 mb-1">
                সাপ্লায়ারের নাম
              </label>
              <input
                id="thr-supplier"
                type="text"
                list="thread-supplier-suggestions"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="যেমন: বিসমিল্লাহ সুতা ঘর"
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <datalist id="thread-supplier-suggestions">
                {knownSuppliers.map((sup) => (
                  <option key={sup} value={sup} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="thr-type" className="block text-xs font-medium text-slate-700 mb-1">
                সুতোর ধরন
              </label>
              <select
                id="thr-type"
                value={threadType}
                onChange={(e) => setThreadType(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              >
                {THREAD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="thr-color" className="block text-xs font-medium text-slate-700 mb-1">
                রঙ / কোড
              </label>
              <input
                id="thr-color"
                type="text"
                value={colorCode}
                onChange={(e) => setColorCode(e.target.value)}
                placeholder="যেমন: সোনালী #১০১"
                maxLength={60}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="thr-unit" className="block text-xs font-medium text-slate-700 mb-1">
                একক
              </label>
              <select
                id="thr-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as ThreadUnit)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              >
                {THREAD_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="thr-qty" className="block text-xs font-medium text-slate-700 mb-1">
                পরিমাণ
              </label>
              <input
                id="thr-qty"
                type="number"
                min={0.5}
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="10"
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label htmlFor="thr-rate" className="block text-xs font-medium text-slate-700 mb-1">
                একক দর (৳)
              </label>
              <input
                id="thr-rate"
                type="number"
                min={1}
                value={unitRate}
                onChange={(e) => setUnitRate(e.target.value)}
                placeholder="250"
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="thr-total" className="block text-xs font-medium text-slate-700 mb-1">
                মোট খরচ
              </label>
              <input
                id="thr-total"
                type="text"
                readOnly
                value={formatTaka(totalCost)}
                className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg font-semibold text-slate-900 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="thr-paid" className="block text-xs font-medium text-slate-700 mb-1">
                নগদ পরিশোধ (৳)
              </label>
              <input
                id="thr-paid"
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <span className="text-xs text-slate-500 tabular-nums">
              বাকি: <strong className="text-amber-700">{formatTaka(previewDue)}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium"
              >
                {submitting ? 'সংরক্ষণ হচ্ছে...' : editingEntry ? 'আপডেট করুন' : 'ক্রয় সেভ করুন'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Pay Supplier Due Modal */}
      <Modal
        open={Boolean(payingEntry)}
        onClose={() => setPayingEntry(null)}
        title="বাকি পরিশোধ"
        subtitle={
          payingEntry
            ? `${payingEntry.supplierName} · বাকি ${formatTaka(payingEntry.dueAmount)}`
            : undefined
        }
      >
        {payingEntry && (
          <form onSubmit={handlePayDueSubmit} className="space-y-4">
            <div>
              <label htmlFor="pay-supplier-amt" className="block text-xs font-medium text-slate-700 mb-1">
                পরিশোধের পরিমাণ (৳)
              </label>
              <input
                id="pay-supplier-amt"
                type="number"
                min={1}
                max={payingEntry.dueAmount}
                value={payInput}
                onChange={(e) => setPayInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingEntry(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={payingBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
              >
                {payingBusy ? 'প্রসেস হচ্ছে...' : 'পরিশোধ নিশ্চিত করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingBusy}
        title="এন্ট্রি মুছে ফেলুন"
        description={`"${deletingEntry?.supplierName || ''}" এর ${formatTaka(deletingEntry?.totalCost || 0)} টাকার এন্ট্রিটি মুছে ফেলতে চান?`}
      />
    </div>
  );
}
