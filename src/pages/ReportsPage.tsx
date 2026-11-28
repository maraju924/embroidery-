import { useMemo } from 'react';
import { FileJson, FileSpreadsheet, Lock, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { buildCsvWithBom, computePaymentChannelBreakdown } from '../utils/calculations';
import { formatDateBD, formatMonthLabel, formatTaka } from '../utils/formatters';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { isOwner } = useAuth();
  const {
    factoryName,
    selectedMonth,
    summary,
    orders,
    incomes,
    expenses,
    threads,
    staff,
    payrolls,
    monthIncomes,
    monthExpenses,
    monthThreads,
    monthPayrollRows,
  } = useData();
  const { showToast } = useToast();

  const paymentChannels = useMemo(
    () =>
      computePaymentChannelBreakdown(
        monthIncomes,
        monthExpenses,
        monthThreads,
        summary.totalSalaryAndAdvancePaid
      ),
    [monthIncomes, monthExpenses, monthThreads, summary.totalSalaryAndAdvancePaid]
  );

  const handleExportMonthlyCsv = () => {
    const headers = ['খাত', 'বিবরণ', 'তারিখ', 'মোট (৳)', 'নগদ (৳)', 'বকেয়া (৳)'];
    const rows: Array<Array<string | number>> = [];

    for (const i of monthIncomes) {
      rows.push(['পার্টি বিল', `${i.partyName} — ${i.workDesc}`, formatDateBD(i.date), i.totalBill, i.paidAmount, i.dueAmount]);
    }
    for (const e of monthExpenses) {
      rows.push([e.category, e.description, formatDateBD(e.date), e.amount, e.amount, 0]);
    }
    for (const t of monthThreads) {
      rows.push([
        'সুতো ক্রয়',
        `${t.supplierName} (${t.threadType})`,
        formatDateBD(t.date),
        t.totalCost,
        t.paidAmount,
        t.dueAmount,
      ]);
    }
    for (const p of monthPayrollRows) {
      const gross = p.baseSalary + p.overtimeAmount + p.bonusAmount;
      rows.push([
        'বেতন',
        `${p.staffName} (${p.role})`,
        p.paidDate ? formatDateBD(p.paidDate) : 'বাকি',
        gross,
        p.status === 'paid' ? gross : p.advanceDeducted,
        p.status === 'paid' ? 0 : Math.max(0, p.netPayable),
      ]);
    }

    const csv = buildCsvWithBom(headers, rows);
    triggerDownload(csv, `embroidery-hisab-${selectedMonth}.csv`, 'text/csv;charset=utf-8;');
    showToast('এক্সেল (CSV) ডাউনলোড হয়েছে।');
  };

  const handleExportJsonBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      factoryName,
      selectedMonth,
      orders,
      incomes,
      expenses,
      threads,
      staff,
      payrolls,
    };
    triggerDownload(
      JSON.stringify(backup, null, 2),
      `embroidery-hisab-backup-${selectedMonth}.json`,
      'application/json;charset=utf-8;'
    );
    showToast('JSON ব্যাকআপ ডাউনলোড হয়েছে।');
  };

  return (
    <div className="space-y-6 print-container">
      {/* Print letterhead */}
      <div className="hidden print-only border-b border-slate-900 pb-3 mb-5">
        <h1 className="text-xl font-bold text-slate-900">{factoryName}</h1>
        <p className="text-xs text-slate-600">{formatMonthLabel(selectedMonth)}</p>
      </div>

      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{formatMonthLabel(selectedMonth)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            এক্সেল (CSV)
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" />
              JSON ব্যাকআপ
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            প্রিন্ট / PDF
          </button>
        </div>
      </div>

      {/* Monthly Profit & Loss */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden print-break-inside-avoid">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">মাসিক লাভ ও ক্ষতির বিবরণী</h2>
          {!isOwner && <Lock className="w-3.5 h-3.5 text-slate-400" />}
        </div>

        {isOwner ? (
          <div className="divide-y divide-slate-100 text-sm">
            <div className="px-5 py-3 flex items-center justify-between">
              <span className="font-medium text-slate-800">মোট নগদ পার্টি বিল আদায়</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {formatTaka(summary.totalCashIncome)}
              </span>
            </div>
            <div className="px-5 py-2.5 flex items-center justify-between text-slate-600">
              <span>পরিশোধিত বেতন ও অগ্রিম</span>
              <span className="tabular-nums text-rose-600">
                -{formatTaka(summary.totalSalaryAndAdvancePaid)}
              </span>
            </div>
            <div className="px-5 py-2.5 flex items-center justify-between text-slate-600">
              <span>সুতো ও কাঁচামাল পরিশোধ</span>
              <span className="tabular-nums text-rose-600">
                -{formatTaka(summary.totalThreadPaid)}
              </span>
            </div>
            <div className="px-5 py-2.5 flex items-center justify-between text-slate-600">
              <span>গাড়ি ভাড়া</span>
              <span className="tabular-nums text-rose-600">
                -{formatTaka(summary.totalTransportExpense)}
              </span>
            </div>
            <div className="px-5 py-2.5 flex items-center justify-between text-slate-600">
              <span>বিদ্যুৎ, ভাড়া ও অন্যান্য</span>
              <span className="tabular-nums text-rose-600">
                -{formatTaka(summary.totalOtherDailyExpense)}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between bg-slate-50/80 font-medium text-slate-900">
              <span>মোট নগদ ব্যয়</span>
              <span className="text-rose-700 tabular-nums">
                {formatTaka(summary.totalCashExpense)}
              </span>
            </div>
            <div className="px-5 py-4 flex items-center justify-between bg-teal-50/50">
              <div>
                <p className="font-bold text-slate-900">
                  নিট ক্যাশ {summary.netCashProfit >= 0 ? 'লাভ' : 'ক্ষতি'}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  মার্জিন {summary.profitMarginPercent}%
                </p>
              </div>
              <span
                className={`text-lg font-bold tabular-nums ${
                  summary.netCashProfit >= 0 ? 'text-teal-800' : 'text-rose-700'
                }`}
              >
                {formatTaka(summary.netCashProfit)}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-400">
            নিট লাভ-ক্ষতির বিবরণী দেখার অনুমতি শুধুমাত্র মালিকের রয়েছে।
          </div>
        )}
      </section>

      {/* Payment Channel Cash Breakdown */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden print-break-inside-avoid">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">পেমেন্ট মাধ্যম অনুযায়ী নগদ সারাংশ</h2>
          <span className="text-xs text-slate-400">নগদ · বিকাশ/নগদ · ব্যাংক</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
          {paymentChannels.map((ch) => (
            <div key={ch.method} className="p-4 sm:px-5 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">{ch.method}</p>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    ch.net >= 0 ? 'text-teal-700' : 'text-rose-600'
                  }`}
                >
                  {formatTaka(ch.net)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>আদায়: <strong className="text-emerald-700">{formatTaka(ch.cashIn)}</strong></span>
                <span>ব্যয়: <strong className="text-rose-600">{formatTaka(ch.cashOut)}</strong></span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Party Receivable & Supplier Payable */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden print-break-inside-avoid">
          <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">পার্টি বকেয়া পাওনা</h2>
            <span className="text-xs font-semibold text-amber-600 tabular-nums">
              {formatTaka(summary.totalReceivableDue)}
            </span>
          </div>

          {summary.partyDues.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">কোনো পার্টি বিল নেই</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">পার্টি</th>
                    <th className="py-2.5 px-4 font-medium text-right">মোট</th>
                    <th className="py-2.5 px-4 font-medium text-right">আদায়</th>
                    <th className="py-2.5 px-4 font-medium text-right">বকেয়া</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.partyDues.map((p) => (
                    <tr key={p.partyName}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{p.partyName}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                        {formatTaka(p.totalBilled)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700">
                        {formatTaka(p.totalPaid)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-amber-600">
                        {formatTaka(p.totalDue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden print-break-inside-avoid">
          <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">সাপ্লায়ার বাকি দেনা</h2>
            <span className="text-xs font-semibold text-rose-600 tabular-nums">
              {formatTaka(summary.totalSupplierDue)}
            </span>
          </div>

          {summary.supplierDues.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">কোনো সুতো ক্রয় নেই</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">সাপ্লায়ার</th>
                    <th className="py-2.5 px-4 font-medium text-right">মোট</th>
                    <th className="py-2.5 px-4 font-medium text-right">পরিশোধ</th>
                    <th className="py-2.5 px-4 font-medium text-right">বাকি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.supplierDues.map((s) => (
                    <tr key={s.supplierName}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{s.supplierName}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                        {formatTaka(s.totalCost)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-indigo-700">
                        {formatTaka(s.totalPaid)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-rose-600">
                        {formatTaka(s.totalDue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
