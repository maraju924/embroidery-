import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  type OrderStatus,
  type PaymentMethod,
  type ProductionOrder,
} from '../types';
import { calculateStitchBill, computeOrderProgressPercent } from '../utils/calculations';
import { formatDateBD, formatIndianNumber, formatTaka, getTodayIso } from '../utils/formatters';

type StatusFilter = 'all' | OrderStatus;

interface OrdersPageProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  অপেক্ষমান: 'bg-slate-100 text-slate-700',
  চলমান: 'bg-teal-50 text-teal-800',
  সম্পন্ন: 'bg-emerald-50 text-emerald-800',
  ডেলিভারি: 'bg-indigo-50 text-indigo-800',
};

export function OrdersPage({ autoOpenNew, onAutoOpenHandled }: OrdersPageProps) {
  const { isOwner } = useAuth();
  const {
    loadingData,
    selectedMonth,
    orders,
    monthOrders,
    staff,
    knownParties,
    knownMachines,
    addOrder,
    updateOrderProgress,
    convertOrderToBill,
    deleteOrder,
  } = useData();
  const { showToast } = useToast();

  const [scopeAll, setScopeAll] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // New Order Modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [orderDate, setOrderDate] = useState(() => {
    const today = getTodayIso();
    return today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`;
  });
  const [deliveryDate, setDeliveryDate] = useState(() => getTodayIso());
  const [partyName, setPartyName] = useState('');
  const [designName, setDesignName] = useState('');
  const [machineNo, setMachineNo] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [totalPieces, setTotalPieces] = useState('');
  const [stitchesPerPiece, setStitchesPerPiece] = useState('');
  const [ratePer1000, setRatePer1000] = useState('12');
  const [manualBill, setManualBill] = useState('');
  const [status, setStatus] = useState<OrderStatus>('চলমান');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Progress Update Modal
  const [progressOrder, setProgressOrder] = useState<ProductionOrder | null>(null);
  const [completedInput, setCompletedInput] = useState('');
  const [progressStatus, setProgressStatus] = useState<OrderStatus>('চলমান');
  const [progressMachine, setProgressMachine] = useState('');
  const [progressOperator, setProgressOperator] = useState('');
  const [progressBusy, setProgressBusy] = useState(false);

  // Convert to Bill Modal
  const [billingOrder, setBillingOrder] = useState<ProductionOrder | null>(null);
  const [billPaidInput, setBillPaidInput] = useState('');
  const [billPaymentMethod, setBillPaymentMethod] = useState<PaymentMethod>('নগদ');
  const [billingBusy, setBillingBusy] = useState(false);

  // Delete Confirm
  const [deletingOrder, setDeletingOrder] = useState<ProductionOrder | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  useEffect(() => {
    const today = getTodayIso();
    setOrderDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
  }, [selectedMonth]);

  useEffect(() => {
    if (autoOpenNew) {
      setNewModalOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpenNew, onAutoOpenHandled]);

  const operators = useMemo(
    () => staff.filter((s) => s.active).map((s) => s.name),
    [staff]
  );

  const activeSourceOrders = scopeAll ? orders : monthOrders;

  const summaryStats = useMemo(() => {
    const runningCount = activeSourceOrders.filter(
      (o) => o.status === 'চলমান' || o.status === 'অপেক্ষমান'
    ).length;
    const readyUnbilled = activeSourceOrders.filter(
      (o) => !o.billed && (o.status === 'সম্পন্ন' || o.completedPieces >= o.totalPieces)
    ).length;
    const totalEstimated = activeSourceOrders.reduce((s, o) => s + o.estimatedBill, 0);
    return { runningCount, readyUnbilled, totalEstimated };
  }, [activeSourceOrders]);

  const filteredOrders = useMemo(() => {
    return activeSourceOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          o.partyName.toLowerCase().includes(q) ||
          o.designName.toLowerCase().includes(q) ||
          o.machineNo.toLowerCase().includes(q) ||
          o.operatorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeSourceOrders, statusFilter, searchQuery]);

  const autoCalcBill = useMemo(
    () =>
      calculateStitchBill(
        Number(totalPieces) || 0,
        Number(stitchesPerPiece) || 0,
        Number(ratePer1000) || 0
      ),
    [totalPieces, stitchesPerPiece, ratePer1000]
  );

  const effectiveEstimatedBill =
    manualBill.trim() !== '' ? Math.max(0, Math.round(Number(manualBill) || 0)) : autoCalcBill;

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const piecesNum = Math.round(Number(totalPieces) || 0);
    if (!partyName.trim() || !designName.trim()) {
      showToast('পার্টির নাম ও ডিজাইনের নাম লিখুন।', 'error');
      return;
    }
    if (piecesNum <= 0) {
      showToast('মোট পিস ০ এর বেশি হতে হবে।', 'error');
      return;
    }
    if (effectiveEstimatedBill <= 0) {
      showToast('আনুমানিক বিল ০ টাকার বেশি হতে হবে।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await addOrder({
        orderDate,
        deliveryDate: deliveryDate || orderDate,
        partyName: partyName.trim(),
        designName: designName.trim(),
        machineNo: machineNo.trim() || 'মেশিন #০১',
        operatorName: operatorName.trim(),
        totalPieces: piecesNum,
        completedPieces: 0,
        stitchesPerPiece: Math.max(0, Math.round(Number(stitchesPerPiece) || 0)),
        ratePer1000Stitches: Math.max(0, Number(ratePer1000) || 0),
        estimatedBill: effectiveEstimatedBill,
        status,
        notes: notes.trim(),
      });
      setPartyName('');
      setDesignName('');
      setTotalPieces('');
      setStitchesPerPiece('');
      setManualBill('');
      setNotes('');
      setNewModalOpen(false);
      showToast('নতুন মেশিন অর্ডার যুক্ত হয়েছে।');
    } catch {
      showToast('অর্ডার সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openProgressModal = (order: ProductionOrder) => {
    setProgressOrder(order);
    setCompletedInput(String(order.completedPieces));
    setProgressStatus(order.status);
    setProgressMachine(order.machineNo);
    setProgressOperator(order.operatorName);
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressOrder) return;
    const completed = Math.min(
      progressOrder.totalPieces,
      Math.max(0, Math.round(Number(completedInput) || 0))
    );
    const autoStatus: OrderStatus =
      completed >= progressOrder.totalPieces && progressStatus === 'চলমান'
        ? 'সম্পন্ন'
        : progressStatus;

    setProgressBusy(true);
    try {
      await updateOrderProgress(progressOrder, {
        completedPieces: completed,
        status: autoStatus,
        machineNo: progressMachine,
        operatorName: progressOperator,
      });
      setProgressOrder(null);
      showToast('অর্ডারের অগ্রগতি আপডেট হয়েছে।');
    } catch {
      showToast('আপডেট করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setProgressBusy(false);
    }
  };

  const openBillModal = (order: ProductionOrder) => {
    setBillingOrder(order);
    setBillPaidInput(String(order.estimatedBill));
    setBillPaymentMethod('নগদ');
  };

  const handleConvertBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingOrder) return;
    const paid = Math.max(0, Math.round(Number(billPaidInput) || 0));
    if (paid > billingOrder.estimatedBill) {
      showToast('নগদ জমা মোট বিলের চেয়ে বেশি হতে পারবে না।', 'error');
      return;
    }
    setBillingBusy(true);
    try {
      await convertOrderToBill(billingOrder, paid, billPaymentMethod);
      setBillingOrder(null);
      showToast('অর্ডারটি পার্টি বিলে রূপান্তর হয়েছে।');
    } catch {
      showToast('বিল তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingOrder) return;
    setDeletingBusy(true);
    try {
      await deleteOrder(deletingOrder.id);
      setDeletingOrder(null);
      showToast('অর্ডার মুছে ফেলা হয়েছে।');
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
          <p className="text-xs text-slate-500">চলমান / অপেক্ষমান অর্ডার</p>
          <p className="text-xl font-bold text-teal-700 mt-1 tabular-nums">
            {summaryStats.runningCount} টি
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">সম্পন্ন (বিল বাকি)</p>
          <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
            {summaryStats.readyUnbilled} টি
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">মোট আনুমানিক বিল</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatTaka(summaryStats.totalEstimated)}
          </p>
        </div>
      </div>

      {/* Orders Toolbar & Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="পার্টি, ডিজাইন বা মেশিন খুঁজুন..."
                  aria-label="অর্ডার অনুসন্ধান"
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setScopeAll(false)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    !scopeAll ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  এই মাস
                </button>
                <button
                  type="button"
                  onClick={() => setScopeAll(true)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    scopeAll ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  সব অর্ডার
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              নতুন অর্ডার
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              সব ({activeSourceOrders.length})
            </button>
            {ORDER_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  statusFilter === st
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={4} />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো মেশিন অর্ডার পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium">পার্টি ও ডিজাইন</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">মেশিন ও অপারেটর</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">উৎপাদন অগ্রগতি</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">ডেলিভারি ও স্ট্যাটাস</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">আনুমানিক বিল</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const pct = computeOrderProgressPercent(order.completedPieces, order.totalPieces);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 min-w-[200px]">
                        <p className="font-medium text-slate-900">{order.partyName}</p>
                        <p className="text-xs text-slate-500">{order.designName}</p>
                        {order.notes && (
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[240px]">
                            {order.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-800">{order.machineNo}</p>
                        <p className="text-xs text-slate-400">{order.operatorName || 'নির্ধারিত নয়'}</p>
                      </td>
                      <td className="py-3 px-4 min-w-[165px]">
                        <div className="flex items-center justify-between text-xs tabular-nums mb-1">
                          <span className="font-medium text-slate-700">
                            {formatIndianNumber(order.completedPieces)} /{' '}
                            {formatIndianNumber(order.totalPieces)} পিস
                          </span>
                          <span className="text-slate-500 font-semibold">{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              pct >= 100 ? 'bg-emerald-600' : 'bg-teal-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium ${STATUS_STYLE[order.status]}`}
                        >
                          {order.status}
                        </span>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-1">
                          ডেলিভারি: {formatDateBD(order.deliveryDate)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatTaka(order.estimatedBill)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!order.billed && (
                            <button
                              type="button"
                              onClick={() => openProgressModal(order)}
                              aria-label={`${order.partyName} পিস আপডেট`}
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                            >
                              + পিস আপডেট
                            </button>
                          )}

                          {order.billed ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-2 py-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              বিলকৃত
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openBillModal(order)}
                              aria-label={`${order.partyName} বিল তৈরি`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              বিল তৈরি
                            </button>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => setDeletingOrder(order)}
                              aria-label={`${order.partyName} অর্ডার মুছুন`}
                              title="মুছুন"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* New Order Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="নতুন মেশিন অর্ডার"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ord-date" className="block text-xs font-medium text-slate-700 mb-1">
                অর্ডারের তারিখ
              </label>
              <input
                id="ord-date"
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="ord-delivery" className="block text-xs font-medium text-slate-700 mb-1">
                ডেলিভারি তারিখ
              </label>
              <input
                id="ord-delivery"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ord-party" className="block text-xs font-medium text-slate-700 mb-1">
                পার্টির নাম
              </label>
              <input
                id="ord-party"
                type="text"
                list="order-party-suggestions"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="যেমন: আরাফাত ফ্যাশন"
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <datalist id="order-party-suggestions">
                {knownParties.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="ord-design" className="block text-xs font-medium text-slate-700 mb-1">
                ডিজাইন ও কাজের বিবরণ
              </label>
              <input
                id="ord-design"
                type="text"
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
                placeholder="যেমন: ঈদ পাঞ্জাবি গলা (গোল্ডেন)"
                maxLength={200}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="ord-machine" className="block text-xs font-medium text-slate-700 mb-1">
                মেশিন নং
              </label>
              <input
                id="ord-machine"
                type="text"
                list="order-machine-suggestions"
                value={machineNo}
                onChange={(e) => setMachineNo(e.target.value)}
                placeholder="মেশিন #০১"
                maxLength={40}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <datalist id="order-machine-suggestions">
                {knownMachines.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="ord-operator" className="block text-xs font-medium text-slate-700 mb-1">
                অপারেটর
              </label>
              <input
                id="ord-operator"
                type="text"
                list="order-operator-suggestions"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="অপারেটরের নাম"
                maxLength={100}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <datalist id="order-operator-suggestions">
                {operators.map((op) => (
                  <option key={op} value={op} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="ord-status" className="block text-xs font-medium text-slate-700 mb-1">
                স্ট্যাটাস
              </label>
              <select
                id="ord-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ord-pieces" className="block text-xs font-medium text-slate-700 mb-1">
                মোট পিস
              </label>
              <input
                id="ord-pieces"
                type="number"
                min={1}
                value={totalPieces}
                onChange={(e) => setTotalPieces(e.target.value)}
                placeholder="200"
                required
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label htmlFor="ord-stitches" className="block text-xs font-medium text-slate-700 mb-1">
                স্টিচ / পিস
              </label>
              <input
                id="ord-stitches"
                type="number"
                min={0}
                value={stitchesPerPiece}
                onChange={(e) => setStitchesPerPiece(e.target.value)}
                placeholder="15000"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label htmlFor="ord-rate" className="block text-xs font-medium text-slate-700 mb-1">
                রেট / ১,০০০ স্টিচ (৳)
              </label>
              <input
                id="ord-rate"
                type="number"
                min={0}
                step="0.5"
                value={ratePer1000}
                onChange={(e) => setRatePer1000(e.target.value)}
                placeholder="12"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="ord-bill" className="block text-xs font-medium text-slate-700 mb-1">
                আনুমানিক মোট বিল (৳)
              </label>
              <input
                id="ord-bill"
                type="number"
                min={1}
                value={manualBill !== '' ? manualBill : autoCalcBill || ''}
                onChange={(e) => setManualBill(e.target.value)}
                placeholder="স্বয়ংক্রিয় হিসাব"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums font-semibold focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label htmlFor="ord-notes" className="block text-xs font-medium text-slate-700 mb-1">
                নোট (ঐচ্ছিক)
              </label>
              <input
                id="ord-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: জরি সুতো দিয়ে কাজ"
                maxLength={240}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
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
              {submitting ? 'সংরক্ষণ হচ্ছে...' : 'অর্ডার সেভ করুন'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Progress Update Modal */}
      <Modal
        open={Boolean(progressOrder)}
        onClose={() => setProgressOrder(null)}
        title="উৎপাদন অগ্রগতি আপডেট"
        subtitle={
          progressOrder
            ? `${progressOrder.partyName} · ${progressOrder.designName}`
            : undefined
        }
      >
        {progressOrder && (
          <form onSubmit={handleSaveProgress} className="space-y-4">
            <div>
              <label htmlFor="prog-pieces" className="block text-xs font-medium text-slate-700 mb-1">
                সম্পন্ন পিস (মোট {progressOrder.totalPieces} পিস)
              </label>
              <input
                id="prog-pieces"
                type="number"
                min={0}
                max={progressOrder.totalPieces}
                value={completedInput}
                onChange={(e) => setCompletedInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prog-status" className="block text-xs font-medium text-slate-700 mb-1">
                  স্ট্যাটাস
                </label>
                <select
                  id="prog-status"
                  value={progressStatus}
                  onChange={(e) => setProgressStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prog-machine" className="block text-xs font-medium text-slate-700 mb-1">
                  মেশিন নং
                </label>
                <input
                  id="prog-machine"
                  type="text"
                  value={progressMachine}
                  onChange={(e) => setProgressMachine(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prog-operator" className="block text-xs font-medium text-slate-700 mb-1">
                অপারেটর
              </label>
              <input
                id="prog-operator"
                type="text"
                value={progressOperator}
                onChange={(e) => setProgressOperator(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProgressOrder(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={progressBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
              >
                {progressBusy ? 'সংরক্ষণ হচ্ছে...' : 'আপডেট করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Convert Order to Party Bill Modal */}
      <Modal
        open={Boolean(billingOrder)}
        onClose={() => setBillingOrder(null)}
        title="১-ক্লিকে পার্টি বিল তৈরি"
        subtitle={
          billingOrder
            ? `${billingOrder.partyName} · মোট বিল ${formatTaka(billingOrder.estimatedBill)}`
            : undefined
        }
      >
        {billingOrder && (
          <form onSubmit={handleConvertBill} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
              <p className="font-medium text-slate-900">{billingOrder.designName}</p>
              <p className="text-slate-500 tabular-nums">
                {formatIndianNumber(billingOrder.totalPieces)} পিস · মোট বিল{' '}
                <strong className="text-slate-900">{formatTaka(billingOrder.estimatedBill)}</strong>
              </p>
            </div>

            <div>
              <label htmlFor="bill-paid" className="block text-xs font-medium text-slate-700 mb-1">
                নগদ জমা (৳) — বাকি থাকলে ০ বা আংশিক লিখুন
              </label>
              <input
                id="bill-paid"
                type="number"
                min={0}
                max={billingOrder.estimatedBill}
                value={billPaidInput}
                onChange={(e) => setBillPaidInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="bill-method" className="block text-xs font-medium text-slate-700 mb-1">
                পেমেন্ট মাধ্যম
              </label>
              <select
                id="bill-method"
                value={billPaymentMethod}
                onChange={(e) => setBillPaymentMethod(e.target.value as PaymentMethod)}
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
                onClick={() => setBillingOrder(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={billingBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
              >
                {billingBusy ? 'তৈরি হচ্ছে...' : 'বিল নিশ্চিত করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingOrder)}
        onClose={() => setDeletingOrder(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingBusy}
        title="অর্ডার মুছে ফেলুন"
        description={`"${deletingOrder?.partyName || ''}" এর "${deletingOrder?.designName || ''}" অর্ডারটি মুছে ফেলতে চান?`}
      />
    </div>
  );
}
