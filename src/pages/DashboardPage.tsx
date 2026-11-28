import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClipboardList, Lock, Plus } from 'lucide-react';
import { DashboardSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import type { AppTab } from '../types';
import { computeMultiMonthTrend, computePercentDelta } from '../utils/calculations';
import { formatDateBD, formatMonthLabel, formatTaka } from '../utils/formatters';

interface DashboardPageProps {
  onNavigate: (tab: AppTab, openNewModal?: boolean) => void;
}

type ChartMode = 'current' | 'trend';

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { isOwner } = useAuth();
  const { loadingData, selectedMonth, summary, orders, incomes, expenses, threads, staff, payrolls } =
    useData();
  const [chartMode, setChartMode] = useState<ChartMode>('current');

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'চলমান' || o.status === 'অপেক্ষমান').length,
    [orders]
  );

  const trendData = useMemo(
    () => computeMultiMonthTrend(selectedMonth, incomes, expenses, threads, staff, payrolls, 6),
    [selectedMonth, incomes, expenses, threads, staff, payrolls]
  );

  const prevMonthPoint = trendData.length >= 2 ? trendData[trendData.length - 2] : null;
  const incomeDelta = prevMonthPoint
    ? computePercentDelta(summary.totalCashIncome, prevMonthPoint.income)
    : null;
  const expenseDelta = prevMonthPoint
    ? computePercentDelta(summary.totalCashExpense, prevMonthPoint.expense)
    : null;

  if (loadingData) {
    return <DashboardSkeleton />;
  }

  const isProfit = summary.netCashProfit >= 0;

  return (
    <div className="space-y-6">
      {/* Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{formatMonthLabel(selectedMonth)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('incomes', true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            আয় লিখুন
          </button>
          <button
            type="button"
            onClick={() => onNavigate('expenses', true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            গাড়ি ভাড়া/খরচ
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5 text-teal-700" />
            চলমান অর্ডার ({activeOrdersCount})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('threads', true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            সুতো কেনা
          </button>
        </div>
      </div>

      {/* Unified Primary KPI Strip */}
      <section
        aria-label="মূল আর্থিক সূচক"
        className="bg-white border border-slate-200/90 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80"
      >
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">মোট নগদ আয়</p>
            {incomeDelta !== null && (
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  incomeDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {incomeDelta >= 0 ? '+' : ''}
                {incomeDelta}%
              </span>
            )}
          </div>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {formatTaka(summary.totalCashIncome)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums mt-1">
            মোট বিল {formatTaka(summary.totalBilledIncome)}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">মোট ব্যয়</p>
            {expenseDelta !== null && (
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  expenseDelta <= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {expenseDelta >= 0 ? '+' : ''}
                {expenseDelta}%
              </span>
            )}
          </div>
          <p className="text-2xl font-bold text-rose-600 tabular-nums mt-1.5">
            {formatTaka(summary.totalCashExpense)}
          </p>
          <p className="text-xs text-slate-400 mt-1">খরচ · সুতো · বেতন</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">নিট ক্যাশ লাভ/ক্ষতি</p>
          {isOwner ? (
            <>
              <p
                className={`text-2xl font-bold tabular-nums mt-1.5 ${
                  isProfit ? 'text-teal-700' : 'text-rose-600'
                }`}
              >
                {formatTaka(summary.netCashProfit)}
              </p>
              <p className="text-xs text-slate-400 tabular-nums mt-1">
                মার্জিন {summary.profitMarginPercent}%
              </p>
            </>
          ) : (
            <div className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
              <Lock className="w-3.5 h-3.5" />
              <span>মালিকের জন্য</span>
            </div>
          )}
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">পার্টি বকেয়া পাওনা</p>
          <p className="text-2xl font-bold text-amber-600 tabular-nums mt-1.5">
            {formatTaka(summary.totalReceivableDue)}
          </p>
          <p className="text-xs text-slate-400 tabular-nums mt-1">
            সাপ্লায়ার বাকি {formatTaka(summary.totalSupplierDue)}
          </p>
        </div>
      </section>

      {/* Clean 4-Column Expense Breakdown Bar */}
      <section
        aria-label="খরচের খাতওয়ারি সারাংশ"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <button
          type="button"
          onClick={() => onNavigate('payroll')}
          className="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl px-4 py-3.5 text-left transition-colors"
        >
          <p className="text-xs text-slate-500">পরিশোধিত বেতন</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
            {formatTaka(summary.totalSalaryAndAdvancePaid)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('threads')}
          className="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl px-4 py-3.5 text-left transition-colors"
        >
          <p className="text-xs text-slate-500">সুতো ও কাঁচামাল</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
            {formatTaka(summary.totalThreadPaid)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl px-4 py-3.5 text-left transition-colors"
        >
          <p className="text-xs text-slate-500">প্রতিদিনের গাড়ি ভাড়া</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
            {formatTaka(summary.totalTransportExpense)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl px-4 py-3.5 text-left transition-colors"
        >
          <p className="text-xs text-slate-500">বিদ্যুৎ ও অন্যান্য</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
            {formatTaka(summary.totalOtherDailyExpense)}
          </p>
        </button>
      </section>

      {/* Two Minimal Charts (with 6-Month Trend Toggle) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              {chartMode === 'current' ? 'আয় বনাম ব্যয়' : '৬ মাসের আয় ও ব্যয়ের ট্রেন্ড'}
            </h2>
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMode('current')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  chartMode === 'current'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                এই মাস
              </button>
              <button
                type="button"
                onClick={() => setChartMode('trend')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  chartMode === 'trend'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                ৬ মাসের ট্রেন্ড
              </button>
            </div>
          </div>

          <div className="h-60 w-full">
            {chartMode === 'current' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.barChartData}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `${Math.round(val / 1000)}k` : String(val)
                    }
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatTaka(Number(value || 0)), 'টাকা']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[5, 5, 0, 0]} maxBarSize={42} isAnimationActive={false}>
                    {summary.barChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `${Math.round(val / 1000)}k` : String(val)
                    }
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatTaka(Number(value || 0)),
                      name === 'income' ? 'নগদ আয়' : 'মোট ব্যয়',
                    ]}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    stroke="#059669"
                    fill="#d1fae5"
                    fillOpacity={0.5}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    stroke="#e11d48"
                    fill="#ffe4e6"
                    fillOpacity={0.4}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">খরচের বিভাজন</h2>
          {summary.expensePieData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 py-10">
              কোনো খরচের তথ্য নেই
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="relative h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.expensePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {summary.expensePieData.map((item, idx) => (
                        <Cell key={idx} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => [formatTaka(Number(value || 0)), 'ব্যয়']}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] text-slate-400">মোট ব্যয়</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatTaka(summary.totalCashExpense)}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-slate-100">
                {summary.expensePieData.map((item) => {
                  const pct =
                    summary.totalCashExpense > 0
                      ? Math.round((item.value / summary.totalCashExpense) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-600 truncate flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-medium text-slate-800 tabular-nums shrink-0">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Clean Recent Ledger */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">সাম্প্রতিক লেনদেন</h2>
          <span className="text-xs text-slate-400 tabular-nums">
            {summary.recentLedger.length} টি
          </span>
        </div>

        {summary.recentLedger.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            এই মাসে কোনো লেনদেন নেই
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-5 font-medium whitespace-nowrap">তারিখ</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">খাত</th>
                  <th className="py-2.5 px-4 font-medium">বিবরণ</th>
                  <th className="py-2.5 px-5 font-medium text-right whitespace-nowrap">টাকা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.recentLedger.slice(0, 10).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateBD(row.date)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.categoryLabel}
                    </td>
                    <td className="py-3 px-4 min-w-[200px]">
                      <span className="font-medium text-slate-900">{row.title}</span>
                      <span className="text-xs text-slate-400 ml-2">{row.subtitle}</span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap tabular-nums">
                      <span
                        className={`font-semibold ${
                          row.direction === 'in' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {row.direction === 'in' ? '+' : '-'} {formatTaka(row.amount)}
                      </span>
                      {row.dueAmount !== undefined && row.dueAmount > 0 && (
                        <span className="block text-[11px] text-amber-600">
                          বকেয়া {formatTaka(row.dueAmount)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
