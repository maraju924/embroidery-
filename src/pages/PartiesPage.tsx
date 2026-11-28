import { useMemo, useState } from 'react';
import { Check, Copy, FileText, Printer, Search } from 'lucide-react';
import { Modal } from '../components/Modal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import type { PartyDueSummary, SupplierDueSummary } from '../types';
import {
  buildPartyDueReminderText,
  computeAllTimePartyLedgers,
  computeAllTimeSupplierLedgers,
} from '../utils/calculations';
import { formatDateBD, formatTaka } from '../utils/formatters';

type LedgerTab = 'parties' | 'suppliers';

export function PartiesPage() {
  const { loadingData, factoryName, incomes, threads } = useData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<LedgerTab>('parties');
  const [searchQuery, setSearchQuery] = useState('');
  const [dueOnly, setDueOnly] = useState(false);

  const [selectedParty, setSelectedParty] = useState<PartyDueSummary | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierDueSummary | null>(null);
  const [copiedReminder, setCopiedReminder] = useState(false);

  const allPartyLedgers = useMemo(() => computeAllTimePartyLedgers(incomes), [incomes]);
  const allSupplierLedgers = useMemo(() => computeAllTimeSupplierLedgers(threads), [threads]);

  const partyTotals = useMemo(() => {
    const billed = allPartyLedgers.reduce((s, p) => s + p.totalBilled, 0);
    const paid = allPartyLedgers.reduce((s, p) => s + p.totalPaid, 0);
    const due = allPartyLedgers.reduce((s, p) => s + p.totalDue, 0);
    return { billed, paid, due };
  }, [allPartyLedgers]);

  const supplierTotals = useMemo(() => {
    const cost = allSupplierLedgers.reduce((s, p) => s + p.totalCost, 0);
    const paid = allSupplierLedgers.reduce((s, p) => s + p.totalPaid, 0);
    const due = allSupplierLedgers.reduce((s, p) => s + p.totalDue, 0);
    return { cost, paid, due };
  }, [allSupplierLedgers]);

  const filteredParties = useMemo(() => {
    return allPartyLedgers.filter((p) => {
      if (dueOnly && p.totalDue <= 0) return false;
      if (searchQuery.trim()) {
        return p.partyName.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });
  }, [allPartyLedgers, dueOnly, searchQuery]);

  const filteredSuppliers = useMemo(() => {
    return allSupplierLedgers.filter((s) => {
      if (dueOnly && s.totalDue <= 0) return false;
      if (searchQuery.trim()) {
        return s.supplierName.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });
  }, [allSupplierLedgers, dueOnly, searchQuery]);

  const selectedPartyBills = useMemo(() => {
    if (!selectedParty) return [];
    return incomes
      .filter((i) => i.partyName.trim() === selectedParty.partyName)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [incomes, selectedParty]);

  const selectedSupplierPurchases = useMemo(() => {
    if (!selectedSupplier) return [];
    return threads
      .filter((t) => t.supplierName.trim() === selectedSupplier.supplierName)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [threads, selectedSupplier]);

  const handleCopyPartyReminder = async (party: PartyDueSummary) => {
    const text = buildPartyDueReminderText(factoryName, party, formatTaka);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReminder(true);
      showToast('বকেয়া রিমাইন্ডার কপি হয়েছে — হোয়াটসঅ্যাপে পাঠান।');
      window.setTimeout(() => setCopiedReminder(false), 2000);
    } catch {
      showToast('কপি করা যায়নি।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* All-Time Summary Strip */}
      <div className="bg-white border border-slate-200/90 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        {activeTab === 'parties' ? (
          <>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">সর্বমোট পার্টি বিল (সব মাস)</p>
              <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatTaka(partyTotals.billed)}
              </p>
            </div>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">সর্বমোট আদায়</p>
              <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                {formatTaka(partyTotals.paid)}
              </p>
            </div>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">মোট বকেয়া পাওনা</p>
              <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
                {formatTaka(partyTotals.due)}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">সর্বমোট সুতো ক্রয় (সব মাস)</p>
              <p className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">
                {formatTaka(supplierTotals.cost)}
              </p>
            </div>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">সর্বমোট পরিশোধ</p>
              <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {formatTaka(supplierTotals.paid)}
              </p>
            </div>
            <div className="p-4 sm:px-5">
              <p className="text-xs text-slate-500">মোট সাপ্লায়ার দেনা</p>
              <p className="text-xl font-bold text-rose-600 mt-1 tabular-nums">
                {formatTaka(supplierTotals.due)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Ledger Section */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveTab('parties')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'parties'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              পার্টি খাতা ({allPartyLedgers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('suppliers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'suppliers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সাপ্লায়ার খাতা ({allSupplierLedgers.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'parties' ? 'পার্টি খুঁজুন...' : 'সাপ্লায়ার খুঁজুন...'}
                aria-label="খাতা অনুসন্ধান"
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="button"
              onClick={() => setDueOnly((prev) => !prev)}
              aria-pressed={dueOnly}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                dueOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              শুধু বাকি আছে
            </button>
          </div>
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={4} />
          </div>
        ) : activeTab === 'parties' ? (
          filteredParties.length === 0 ? (
            <div className="py-12 px-6 text-center text-sm text-slate-400">
              কোনো পার্টির হিসাব পাওয়া যায়নি
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">পার্টির নাম</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অর্ডার</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">মোট বিল</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">আদায়</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">বকেয়া</th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParties.map((party) => (
                    <tr key={party.partyName} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900 min-w-[180px]">
                        {party.partyName}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {party.orderCount} টি
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                        {formatTaka(party.totalBilled)}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-medium tabular-nums whitespace-nowrap">
                        {formatTaka(party.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                        <span className={party.totalDue > 0 ? 'text-amber-600' : 'text-slate-300'}>
                          {formatTaka(party.totalDue)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedParty(party)}
                            aria-label={`${party.partyName} স্টেটমেন্ট`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            স্টেটমেন্ট
                          </button>
                          {party.totalDue > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleCopyPartyReminder(party)}
                              aria-label={`${party.partyName} বকেয়া রিমাইন্ডার কপি`}
                              title="হোয়াটসঅ্যাপ রিমাইন্ডার কপি"
                              className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredSuppliers.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো সাপ্লায়ারের হিসাব পাওয়া যায়নি
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium">সাপ্লায়ারের নাম</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">ক্রয়</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">মোট খরচ</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">পরিশোধ</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">বাকি দেনা</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.map((sup) => (
                  <tr key={sup.supplierName} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-900 min-w-[180px]">
                      {sup.supplierName}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {sup.purchaseCount} টি
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                      {formatTaka(sup.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right text-indigo-700 font-medium tabular-nums whitespace-nowrap">
                      {formatTaka(sup.totalPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                      <span className={sup.totalDue > 0 ? 'text-rose-600' : 'text-slate-300'}>
                        {formatTaka(sup.totalDue)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedSupplier(sup)}
                        aria-label={`${sup.supplierName} স্টেটমেন্ট`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        বিবরণী
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Party Statement Modal */}
      <Modal
        open={Boolean(selectedParty)}
        onClose={() => setSelectedParty(null)}
        title="পার্টি খাতার বিবরণী"
        subtitle={
          selectedParty
            ? `${selectedParty.partyName} · সর্বমোট ${selectedParty.orderCount} টি বিল`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedParty && (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{factoryName}</h3>
                  <p className="text-xs text-slate-500">পার্টি স্টেটমেন্ট — {selectedParty.partyName}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-slate-400">বর্তমান বকেয়া</p>
                  <p className="text-base font-bold text-amber-600 tabular-nums">
                    {formatTaka(selectedParty.totalDue)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 rounded-lg p-3 text-xs">
                <div>
                  <p className="text-slate-400">মোট বিল</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatTaka(selectedParty.totalBilled)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">মোট আদায়</p>
                  <p className="font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatTaka(selectedParty.totalPaid)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">বকেয়া</p>
                  <p className="font-bold text-amber-600 tabular-nums mt-0.5">
                    {formatTaka(selectedParty.totalDue)}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200/80 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-medium">তারিখ</th>
                      <th className="py-2 px-3 font-medium">কাজের বিবরণ</th>
                      <th className="py-2 px-3 font-medium text-right">বিল</th>
                      <th className="py-2 px-3 font-medium text-right">আদায়</th>
                      <th className="py-2 px-3 font-medium text-right">বকেয়া</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedPartyBills.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 px-3 tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateBD(b.date)}
                        </td>
                        <td className="py-2 px-3 text-slate-800">{b.workDesc}</td>
                        <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                          {formatTaka(b.totalBill)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-emerald-700">
                          {formatTaka(b.paidAmount)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-semibold text-amber-600">
                          {formatTaka(b.dueAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center justify-end gap-2">
              {selectedParty.totalDue > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyPartyReminder(selectedParty)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                >
                  {copiedReminder ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedReminder ? 'কপি হয়েছে' : 'হোয়াটসঅ্যাপ রিমাইন্ডার কপি'}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                প্রিন্ট / PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Supplier Statement Modal */}
      <Modal
        open={Boolean(selectedSupplier)}
        onClose={() => setSelectedSupplier(null)}
        title="সাপ্লায়ার খাতার বিবরণী"
        subtitle={
          selectedSupplier
            ? `${selectedSupplier.supplierName} · মোট ${selectedSupplier.purchaseCount} টি ক্রয়`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedSupplier && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 rounded-lg p-3 text-xs border border-slate-200/80">
              <div>
                <p className="text-slate-400">মোট ক্রয়</p>
                <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatTaka(selectedSupplier.totalCost)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">মোট পরিশোধ</p>
                <p className="font-bold text-indigo-700 tabular-nums mt-0.5">
                  {formatTaka(selectedSupplier.totalPaid)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">বাকি দেনা</p>
                <p className="font-bold text-rose-600 tabular-nums mt-0.5">
                  {formatTaka(selectedSupplier.totalDue)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200/80 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-medium">তারিখ</th>
                    <th className="py-2 px-3 font-medium">বিবরণ</th>
                    <th className="py-2 px-3 font-medium text-right">মোট</th>
                    <th className="py-2 px-3 font-medium text-right">পরিশোধ</th>
                    <th className="py-2 px-3 font-medium text-right">বাকি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedSupplierPurchases.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 px-3 tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateBD(t.date)}
                      </td>
                      <td className="py-2 px-3 text-slate-800">
                        {t.threadType} ({t.quantity} {t.unit})
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-900">
                        {formatTaka(t.totalCost)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-indigo-700">
                        {formatTaka(t.paidAmount)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-semibold text-rose-600">
                        {formatTaka(t.dueAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="no-print flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                প্রিন্ট / PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
