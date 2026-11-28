import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, History, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import { PartyInvoiceModal } from '../components/PartyInvoiceModal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { PAYMENT_METHODS, type IncomeEntry, type PaymentMethod } from '../types';
import { calculateDue, calculateStitchBill } from '../utils/calculations';
import { formatDateBD, formatTaka, getTodayIso } from '../utils/formatters';

type IncomeFilter = 'all' | 'due' | 'paid';

interface IncomePageProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

export function IncomePage({ autoOpenNew, onAutoOpenHandled }: IncomePageProps) {
  const { isOwner } = useAuth();
  const {
    loadingData,
    factoryName,
    selectedMonth,
    monthIncomes,
    knownParties,
    addIncome,
    updateIncome,
    collectIncomeDue,
    deleteIncome,
  } = useData();
  const { showToast } = useToast();

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<IncomeEntry | null>(null);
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

  const [partyName, setPartyName] = useState('');
  const [workDesc, setWorkDesc] = useState('');
  const [useStitchCalc, setUseStitchCalc] = useState(false);
  const [pieces, setPieces] = useState('');
  const [stitchesPerPiece, setStitchesPerPiece] = useState('');
  const [ratePer1000, setRatePer1000] = useState('');
  const [totalBillInput, setTotalBillInput] = useState('');
  const [paidInput, setPaidInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('নগদ');
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<IncomeFilter>('all');

  const [collectingEntry, setCollectingEntry] = useState<IncomeEntry | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectDate, setCollectDate] = useState(getTodayIso());
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('নগদ');
  const [collectingBusy, setCollectingBusy] = useState(false);

  const [historyEntry, setHistoryEntry] = useState<IncomeEntry | null>(null);
  const [invoiceEntry, setInvoiceEntry] = useState<IncomeEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<IncomeEntry | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const calculatedStitchBill = useMemo(
    () =>
      calculateStitchBill(
        Number(pieces) || 0,
        Number(stitchesPerPiece) || 0,
        Number(ratePer1000) || 0
      ),
    [pieces, stitchesPerPiece, ratePer1000]
  );

  const effectiveTotalBill = useStitchCalc
    ? calculatedStitchBill
    : Math.max(0, Math.round(Number(totalBillInput) || 0));
  const effectivePaid = Math.max(0, Math.round(Number(paidInput) || 0));
  const previewDue = calculateDue(effectiveTotalBill, effectivePaid);

  const filteredIncomes = useMemo(() => {
    return monthIncomes.filter((item) => {
      if (filterStatus === 'due' && item.dueAmount <= 0) return false;
      if (filterStatus === 'paid' && item.dueAmount > 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.partyName.toLowerCase().includes(q) ||
          item.workDesc.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [monthIncomes, filterStatus, searchQuery]);

  const monthTotals = useMemo(() => {
    const billed = monthIncomes.reduce((s, i) => s + i.totalBill, 0);
    const paid = monthIncomes.reduce((s, i) => s + i.paidAmount, 0);
    const due = monthIncomes.reduce((s, i) => s + i.dueAmount, 0);
    return { billed, paid, due };
  }, [monthIncomes]);

  const openNewIncomeModal = () => {
    const today = getTodayIso();
    setEditingEntry(null);
    setDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
    setPartyName('');
    setWorkDesc('');
    setPieces('');
    setStitchesPerPiece('');
    setRatePer1000('');
    setTotalBillInput('');
    setPaidInput('');
    setPaymentMethod('নগদ');
    setUseStitchCalc(false);
    setNewModalOpen(true);
  };

  const openEditIncomeModal = (entry: IncomeEntry) => {
    setEditingEntry(entry);
    setDate(entry.date);
    setPartyName(entry.partyName);
    setWorkDesc(entry.workDesc);
    const hasStitch = Boolean(entry.pieces && entry.stitchesPerPiece && entry.ratePer1000Stitches);
    setUseStitchCalc(hasStitch);
    setPieces(entry.pieces ? String(entry.pieces) : '');
    setStitchesPerPiece(entry.stitchesPerPiece ? String(entry.stitchesPerPiece) : '');
    setRatePer1000(entry.ratePer1000Stitches ? String(entry.ratePer1000Stitches) : '');
    setTotalBillInput(String(entry.totalBill));
    setPaidInput(String(entry.paidAmount));
    setPaymentMethod(entry.paymentMethod);
    setNewModalOpen(true);
  };

  const handleSaveIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim() || !workDesc.trim()) {
      showToast('পার্টির নাম ও কাজের বিবরণ লিখুন।', 'error');
      return;
    }
    if (effectiveTotalBill <= 0) {
      showToast('মোট বিল ০ টাকার বেশি হতে হবে।', 'error');
      return;
    }
    if (effectivePaid > effectiveTotalBill) {
      showToast('নগদ জমা মোট বিলের চেয়ে বেশি হতে পারবে না।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        date,
        partyName: partyName.trim(),
        workDesc: workDesc.trim(),
        pieces: useStitchCalc ? Number(pieces) || undefined : undefined,
        stitchesPerPiece: useStitchCalc ? Number(stitchesPerPiece) || undefined : undefined,
        ratePer1000Stitches: useStitchCalc ? Number(ratePer1000) || undefined : undefined,
        totalBill: effectiveTotalBill,
        paidAmount: effectivePaid,
        paymentMethod,
      };

      if (editingEntry) {
        await updateIncome(editingEntry, payload);
        showToast('পার্টি বিল আপডেট হয়েছে।');
      } else {
        await addIncome(payload);
        showToast('নতুন পার্টি বিল সংরক্ষিত হয়েছে।');
      }

      setEditingEntry(null);
      setPartyName('');
      setWorkDesc('');
      setPieces('');
      setStitchesPerPiece('');
      setRatePer1000('');
      setTotalBillInput('');
      setPaidInput('');
      setUseStitchCalc(false);
      setNewModalOpen(false);
    } catch {
      showToast('বিল সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openCollectModal = (entry: IncomeEntry) => {
    setCollectingEntry(entry);
    setCollectAmount(String(entry.dueAmount));
    setCollectDate(getTodayIso());
    setCollectMethod('নগদ');
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingEntry) return;
    const amt = Math.round(Number(collectAmount) || 0);
    if (amt <= 0 || amt > collectingEntry.dueAmount) {
      showToast('সঠিক আদায়ের পরিমাণ লিখুন।', 'error');
      return;
    }

    setCollectingBusy(true);
    try {
      await collectIncomeDue(collectingEntry, {
        date: collectDate,
        amount: amt,
        method: collectMethod,
      });
      setCollectingEntry(null);
      showToast(`${formatTaka(amt)} বকেয়া আদায় হয়েছে।`);
    } catch {
      showToast('বকেয়া আদায় ব্যর্থ হয়েছে।', 'error');
    } finally {
      setCollectingBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setDeletingBusy(true);
    try {
      await deleteIncome(deletingEntry.id);
      setDeletingEntry(null);
      showToast('বিল মুছে ফেলা হয়েছে।');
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
          <p className="text-xs text-slate-500">মোট পার্টি বিল</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatTaka(monthTotals.billed)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">মোট নগদ আদায়</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatTaka(monthTotals.paid)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">পার্টি বকেয়া</p>
          <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
            {formatTaka(monthTotals.due)}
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
                placeholder="পার্টি বা কাজ খুঁজুন..."
                aria-label="পার্টি বিল অনুসন্ধান"
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg self-start">
              {(
                [
                  { id: 'all', label: 'সব বিল' },
                  { id: 'due', label: 'বকেয়া আছে' },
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
            onClick={openNewIncomeModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            নতুন বিল
          </button>
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={4} />
          </div>
        ) : filteredIncomes.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো পার্টি বিল পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">তারিখ</th>
                  <th className="py-2.5 px-4 font-medium">পার্টি ও কাজ</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">মোট বিল</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">আদায়</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">বকেয়া</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIncomes.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateBD(item.date)}
                    </td>
                    <td className="py-3 px-4 min-w-[200px]">
                      <p className="font-medium text-slate-900">{item.partyName}</p>
                      <p className="text-xs text-slate-400">
                        {item.workDesc} · {item.paymentMethod}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatTaka(item.totalBill)}
                    </td>
                    <td className="py-3 px-4 text-right text-emerald-700 font-medium tabular-nums whitespace-nowrap">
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
                            onClick={() => openCollectModal(item)}
                            aria-label={`${item.partyName} বকেয়া আদায়`}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
                          >
                            বকেয়া আদায়
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700 font-medium px-1.5">
                            পরিশোধিত
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceEntry(item)}
                          aria-label={`${item.partyName} বিল রসিদ`}
                          title="বিল রসিদ ও প্রিন্ট"
                          className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryEntry(item)}
                          aria-label={`${item.partyName} পেমেন্ট হিস্ট্রি`}
                          title="পেমেন্ট হিস্ট্রি"
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        {isOwner && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditIncomeModal(item)}
                              aria-label={`${item.partyName} বিল এডিট`}
                              title="এডিট"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingEntry(item)}
                              aria-label={`${item.partyName} বিল মুছুন`}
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

      {/* New / Edit Income Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => {
          setNewModalOpen(false);
          setEditingEntry(null);
        }}
        title={editingEntry ? 'পার্টি বিল এডিট' : 'নতুন পার্টি বিল'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveIncome} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="inc-date" className="block text-xs font-medium text-slate-700 mb-1">
                তারিখ
              </label>
              <input
                id="inc-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="inc-party" className="block text-xs font-medium text-slate-700 mb-1">
                পার্টির নাম
              </label>
              <input
                id="inc-party"
                type="text"
                list="income-party-suggestions"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="যেমন: আরাফাত ফ্যাশন"
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <datalist id="income-party-suggestions">
                {knownParties.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label htmlFor="inc-work" className="block text-xs font-medium text-slate-700 mb-1">
              কাজের বিবরণ
            </label>
            <input
              id="inc-work"
              type="text"
              value={workDesc}
              onChange={(e) => setWorkDesc(e.target.value)}
              placeholder="যেমন: পাঞ্জাবি গলা, থ্রি-পিস"
              maxLength={200}
              required
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          {/* Toggleable Stitch Rate Calculator */}
          <div>
            <button
              type="button"
              onClick={() => setUseStitchCalc((prev) => !prev)}
              aria-pressed={useStitchCalc}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                useStitchCalc
                  ? 'bg-teal-50 text-teal-800 border-teal-300'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              স্টিচ-রেট ক্যালকুলেটর {useStitchCalc ? 'চালু আছে' : 'ব্যবহার করুন'}
            </button>
          </div>

          {useStitchCalc && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="inc-pieces" className="block text-xs font-medium text-slate-700 mb-1">
                  মোট পিস
                </label>
                <input
                  id="inc-pieces"
                  type="number"
                  min={1}
                  value={pieces}
                  onChange={(e) => setPieces(e.target.value)}
                  placeholder="100"
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="inc-stitches" className="block text-xs font-medium text-slate-700 mb-1">
                  স্টিচ/পিস
                </label>
                <input
                  id="inc-stitches"
                  type="number"
                  min={100}
                  value={stitchesPerPiece}
                  onChange={(e) => setStitchesPerPiece(e.target.value)}
                  placeholder="15000"
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="inc-rate" className="block text-xs font-medium text-slate-700 mb-1">
                  রেট/১,০০০ স্টিচ (৳)
                </label>
                <input
                  id="inc-rate"
                  type="number"
                  min={0.5}
                  step="0.5"
                  value={ratePer1000}
                  onChange={(e) => setRatePer1000(e.target.value)}
                  placeholder="12"
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="inc-total" className="block text-xs font-medium text-slate-700 mb-1">
                মোট বিল (৳)
              </label>
              <input
                id="inc-total"
                type="number"
                min={1}
                readOnly={useStitchCalc}
                value={useStitchCalc ? calculatedStitchBill || '' : totalBillInput}
                onChange={(e) => setTotalBillInput(e.target.value)}
                placeholder="0"
                className={`w-full px-3 py-2 text-sm border rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600 ${
                  useStitchCalc
                    ? 'bg-slate-100 border-slate-200 font-semibold text-slate-900'
                    : 'bg-white border-slate-300'
                }`}
              />
            </div>

            <div>
              <label htmlFor="inc-paid" className="block text-xs font-medium text-slate-700 mb-1">
                নগদ জমা (৳)
              </label>
              <input
                id="inc-paid"
                type="number"
                min={0}
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="inc-method" className="block text-xs font-medium text-slate-700 mb-1">
                মাধ্যম
              </label>
              <select
                id="inc-method"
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

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <span className="text-xs text-slate-500 tabular-nums">
              বকেয়া: <strong className="text-amber-700">{formatTaka(previewDue)}</strong>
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
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium"
              >
                {submitting ? 'সংরক্ষণ হচ্ছে...' : editingEntry ? 'আপডেট করুন' : 'বিল সেভ করুন'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Collect Due Modal */}
      <Modal
        open={Boolean(collectingEntry)}
        onClose={() => setCollectingEntry(null)}
        title="বকেয়া আদায়"
        subtitle={
          collectingEntry
            ? `${collectingEntry.partyName} · বকেয়া ${formatTaka(collectingEntry.dueAmount)}`
            : undefined
        }
      >
        {collectingEntry && (
          <form onSubmit={handleCollectSubmit} className="space-y-4">
            <div>
              <label htmlFor="collect-date" className="block text-xs font-medium text-slate-700 mb-1">
                তারিখ
              </label>
              <input
                id="collect-date"
                type="date"
                value={collectDate}
                onChange={(e) => setCollectDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="collect-amount" className="block text-xs font-medium text-slate-700 mb-1">
                টাকার পরিমাণ (৳)
              </label>
              <input
                id="collect-amount"
                type="number"
                min={1}
                max={collectingEntry.dueAmount}
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="collect-method" className="block text-xs font-medium text-slate-700 mb-1">
                মাধ্যম
              </label>
              <select
                id="collect-method"
                value={collectMethod}
                onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectingEntry(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={collectingBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg"
              >
                {collectingBusy ? 'সংরক্ষণ হচ্ছে...' : 'আদায় নিশ্চিত করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Payment History Modal */}
      <Modal
        open={Boolean(historyEntry)}
        onClose={() => setHistoryEntry(null)}
        title="পেমেন্ট হিস্ট্রি"
        subtitle={historyEntry ? `${historyEntry.partyName} · ${historyEntry.workDesc}` : undefined}
      >
        {historyEntry && (
          <div className="space-y-3">
            {historyEntry.paymentHistory.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">কোনো কিস্তি জমা হয়নি</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {historyEntry.paymentHistory.map((h, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between px-4 py-2.5 text-sm bg-white"
                  >
                    <div>
                      <p className="font-medium text-slate-800">{h.method}</p>
                      <p className="text-xs text-slate-400 tabular-nums">{formatDateBD(h.date)}</p>
                    </div>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      +{formatTaka(h.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <PartyInvoiceModal
        entry={invoiceEntry}
        factoryName={factoryName}
        onClose={() => setInvoiceEntry(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingBusy}
        title="বিল মুছে ফেলুন"
        description={`"${deletingEntry?.partyName || ''}" এর ${formatTaka(deletingEntry?.totalBill || 0)} টাকার বিলটি মুছে ফেলতে চান?`}
      />
    </div>
  );
}
