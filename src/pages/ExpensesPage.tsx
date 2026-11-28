import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type ExpenseEntry,
  type PaymentMethod,
} from '../types';
import { formatDateBD, formatTaka, getTodayIso } from '../utils/formatters';

type CategoryFilter = 'all' | ExpenseCategory;

interface ExpensesPageProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

export function ExpensesPage({ autoOpenNew, onAutoOpenHandled }: ExpensesPageProps) {
  const { isOwner } = useAuth();
  const { loadingData, selectedMonth, monthExpenses, addExpense, updateExpense, deleteExpense } =
    useData();
  const { showToast } = useToast();

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExpenseEntry | null>(null);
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

  const [category, setCategory] = useState<ExpenseCategory>('গাড়ি ভাড়া');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('নগদ');
  const [submitting, setSubmitting] = useState(false);

  const [filterCat, setFilterCat] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [deletingEntry, setDeletingEntry] = useState<ExpenseEntry | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const totals = useMemo(() => {
    const transport = monthExpenses
      .filter((e) => e.category === 'গাড়ি ভাড়া')
      .reduce((s, e) => s + e.amount, 0);
    const total = monthExpenses.reduce((s, e) => s + e.amount, 0);
    return { transport, total, other: total - transport };
  }, [monthExpenses]);

  const filteredExpenses = useMemo(() => {
    return monthExpenses.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [monthExpenses, filterCat, searchQuery]);

  const openNewExpenseModal = () => {
    const today = getTodayIso();
    setEditingEntry(null);
    setDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
    setCategory('গাড়ি ভাড়া');
    setDescription('');
    setAmount('');
    setPaymentMethod('নগদ');
    setNewModalOpen(true);
  };

  const openEditExpenseModal = (entry: ExpenseEntry) => {
    setEditingEntry(entry);
    setDate(entry.date);
    setCategory(entry.category);
    setDescription(entry.description);
    setAmount(String(entry.amount));
    setPaymentMethod(entry.paymentMethod);
    setNewModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Math.round(Number(amount) || 0);
    if (!description.trim()) {
      showToast('খরচের বিবরণ লিখুন।', 'error');
      return;
    }
    if (numAmount <= 0) {
      showToast('টাকার পরিমাণ ০ এর বেশি হতে হবে।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        date,
        category,
        description: description.trim(),
        amount: numAmount,
        paymentMethod,
      };
      if (editingEntry) {
        await updateExpense(editingEntry.id, payload);
        showToast('খরচ আপডেট হয়েছে।');
      } else {
        await addExpense(payload);
        showToast(`${category} বাবদ ${formatTaka(numAmount)} যুক্ত হয়েছে।`);
      }
      setEditingEntry(null);
      setDescription('');
      setAmount('');
      setNewModalOpen(false);
    } catch {
      showToast('খরচ সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setDeletingBusy(true);
    try {
      await deleteExpense(deletingEntry.id);
      setDeletingEntry(null);
      showToast('খরচ মুছে ফেলা হয়েছে।');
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
          <p className="text-xs text-slate-500">মোট গাড়ি ভাড়া</p>
          <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
            {formatTaka(totals.transport)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">মোট দৈনিক খরচ</p>
          <p className="text-xl font-bold text-rose-600 mt-1 tabular-nums">
            {formatTaka(totals.total)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">অন্যান্য খরচ</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatTaka(totals.other)}
          </p>
        </div>
      </div>

      {/* Filters & Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="বিবরণ খুঁজুন..."
                aria-label="খরচ অনুসন্ধান"
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="button"
              onClick={openNewExpenseModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              নতুন খরচ
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterCat === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              সব খরচ
            </button>
            {EXPENSE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterCat === cat
                    ? cat === 'গাড়ি ভাড়া'
                      ? 'bg-amber-600 text-white'
                      : 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'গাড়ি ভাড়া' ? 'শুধু গাড়ি ভাড়া' : cat}
              </button>
            ))}
          </div>
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={4} />
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো খরচ পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">তারিখ</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">খাত</th>
                  <th className="py-2.5 px-4 font-medium">বিবরণ</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">মাধ্যম</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">টাকা</th>
                  {isOwner && (
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateBD(item.date)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          item.category === 'গাড়ি ভাড়া' ? 'text-amber-700' : 'text-slate-700'
                        }
                      >
                        {item.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-900 min-w-[200px]">{item.description}</td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {item.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-rose-600 tabular-nums whitespace-nowrap">
                      {formatTaka(item.amount)}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditExpenseModal(item)}
                            aria-label={`${item.description} খরচ এডিট`}
                            title="এডিট"
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEntry(item)}
                            aria-label={`${item.description} খরচ মুছুন`}
                            title="মুছুন"
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* New / Edit Expense Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => {
          setNewModalOpen(false);
          setEditingEntry(null);
        }}
        title={editingEntry ? 'খরচ এডিট করুন' : 'নতুন খরচ ও গাড়ি ভাড়া'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="exp-date" className="block text-xs font-medium text-slate-700 mb-1">
                তারিখ
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="exp-category" className="block text-xs font-medium text-slate-700 mb-1">
                খাত
              </label>
              <select
                id="exp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="exp-desc" className="block text-xs font-medium text-slate-700 mb-1">
              বিবরণ
            </label>
            <input
              id="exp-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="যেমন: ইসলামপুর ডেলিভারি পিকআপ ভাড়া"
              maxLength={240}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-700 mb-1">
                টাকা (৳)
              </label>
              <input
                id="exp-amount"
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="exp-method" className="block text-xs font-medium text-slate-700 mb-1">
                মাধ্যম
              </label>
              <select
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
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
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium"
            >
              {submitting ? 'সংরক্ষণ হচ্ছে...' : editingEntry ? 'আপডেট করুন' : 'খরচ যোগ করুন'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingBusy}
        title="খরচ মুছে ফেলুন"
        description={`"${deletingEntry?.description || ''}" (${formatTaka(deletingEntry?.amount || 0)}) মুছে ফেলতে চান?`}
      />
    </div>
  );
}
