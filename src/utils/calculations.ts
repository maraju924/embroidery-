import type {
  ExpenseEntry,
  IncomeEntry,
  LedgerRow,
  MonthlySummary,
  PartyDueSummary,
  PayrollRecord,
  StaffMember,
  SupplierDueSummary,
  ThreadPurchase,
} from '../types';

/**
 * Stitch-rate embroidery billing formula:
 * (pieces × stitchesPerPiece / 1000) × ratePer1000Stitches
 */
export function calculateStitchBill(
  pieces: number,
  stitchesPerPiece: number,
  ratePer1000Stitches: number
): number {
  if (
    !Number.isFinite(pieces) ||
    !Number.isFinite(stitchesPerPiece) ||
    !Number.isFinite(ratePer1000Stitches) ||
    pieces <= 0 ||
    stitchesPerPiece <= 0 ||
    ratePer1000Stitches <= 0
  ) {
    return 0;
  }
  return Math.round(((pieces * stitchesPerPiece) / 1000) * ratePer1000Stitches);
}

/**
 * Calculates total thread/raw material purchase cost.
 */
export function calculateThreadTotal(quantity: number, unitRate: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitRate) || quantity <= 0 || unitRate < 0) {
    return 0;
  }
  return Math.round(quantity * unitRate);
}

/**
 * Computes non-negative due amount clamped at 0.
 */
export function calculateDue(totalAmount: number, paidAmount: number): number {
  const safeTotal = Number.isFinite(totalAmount) ? Math.max(0, Math.round(totalAmount)) : 0;
  const safePaid = Number.isFinite(paidAmount) ? Math.max(0, Math.round(paidAmount)) : 0;
  return Math.max(0, safeTotal - Math.min(safePaid, safeTotal));
}

/**
 * Computes net payable remaining at month end:
 * baseSalary + overtimeAmount + bonusAmount - advanceDeducted
 */
export function calculatePayrollNetPayable(
  baseSalary: number,
  overtimeAmount: number,
  bonusAmount: number,
  advanceDeducted: number
): number {
  const base = Number.isFinite(baseSalary) ? Math.max(0, Math.round(baseSalary)) : 0;
  const ot = Number.isFinite(overtimeAmount) ? Math.max(0, Math.round(overtimeAmount)) : 0;
  const bonus = Number.isFinite(bonusAmount) ? Math.max(0, Math.round(bonusAmount)) : 0;
  const adv = Number.isFinite(advanceDeducted) ? Math.max(0, Math.round(advanceDeducted)) : 0;
  return base + ot + bonus - adv;
}

/**
 * Total monthly gross compensation for a payroll record.
 */
export function getPayrollGrossBill(record: Pick<PayrollRecord, 'baseSalary' | 'overtimeAmount' | 'bonusAmount'>): number {
  return Math.max(0, record.baseSalary) + Math.max(0, record.overtimeAmount) + Math.max(0, record.bonusAmount);
}

/**
 * Cash already paid out for this payroll record in this month:
 * - If paid: full gross (mid-month advance + month-end net payable = base + OT + bonus, or advance if advance exceeded gross).
 * - If unpaid: mid-month advance already handed out.
 */
export function getPayrollCashPaid(record: Pick<PayrollRecord, 'baseSalary' | 'overtimeAmount' | 'bonusAmount' | 'advanceDeducted' | 'status'>): number {
  const gross = getPayrollGrossBill(record);
  const advance = Math.max(0, record.advanceDeducted);
  if (record.status === 'paid') {
    return Math.max(gross, advance);
  }
  return advance;
}

/**
 * Builds effective payroll rows for a selected month combining active staff with existing payroll records.
 */
export function buildMonthlyPayrollRows(
  monthKey: string,
  staff: StaffMember[],
  payrolls: PayrollRecord[]
): PayrollRecord[] {
  const payrollByStaffId = new Map<string, PayrollRecord>();
  for (const p of payrolls) {
    if (p.monthKey === monthKey) {
      payrollByStaffId.set(p.staffId, p);
    }
  }

  const rows: PayrollRecord[] = [];
  const seenStaffIds = new Set<string>();

  for (const member of staff) {
    const existing = payrollByStaffId.get(member.id);
    if (existing) {
      rows.push(existing);
      seenStaffIds.add(member.id);
    } else if (member.active) {
      rows.push({
        id: `${monthKey}_${member.id}`,
        monthKey,
        staffId: member.id,
        staffName: member.name,
        group: member.group,
        role: member.role,
        machineNo: member.machineNo,
        baseSalary: member.baseSalary,
        overtimeAmount: 0,
        bonusAmount: 0,
        advanceDeducted: 0,
        netPayable: member.baseSalary,
        status: 'unpaid',
        paidDate: '',
        updatedAt: '',
      });
      seenStaffIds.add(member.id);
    }
  }

  // Include historical payroll records even if staff member was later removed/inactive
  for (const p of payrolls) {
    if (p.monthKey === monthKey && !seenStaffIds.has(p.staffId)) {
      rows.push(p);
    }
  }

  return rows;
}

/**
 * Computes all Dashboard KPIs, mini-cards, chart series, live ledger, and due summaries for a given monthKey.
 */
export function computeMonthlySummary(
  monthKey: string,
  incomes: IncomeEntry[],
  expenses: ExpenseEntry[],
  threads: ThreadPurchase[],
  staff: StaffMember[],
  payrolls: PayrollRecord[]
): MonthlySummary {
  const monthIncomes = incomes.filter((i) => i.monthKey === monthKey);
  const monthExpenses = expenses.filter((e) => e.monthKey === monthKey);
  const monthThreads = threads.filter((t) => t.monthKey === monthKey);
  const monthPayrollRows = buildMonthlyPayrollRows(monthKey, staff, payrolls);

  const totalCashIncome = monthIncomes.reduce((sum, i) => sum + i.paidAmount, 0);
  const totalBilledIncome = monthIncomes.reduce((sum, i) => sum + i.totalBill, 0);
  const totalReceivableDue = monthIncomes.reduce((sum, i) => sum + i.dueAmount, 0);

  const totalTransportExpense = monthExpenses
    .filter((e) => e.category === 'গাড়ি ভাড়া')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalDailyExpense = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalOtherDailyExpense = totalDailyExpense - totalTransportExpense;

  const totalThreadCost = monthThreads.reduce((sum, t) => sum + t.totalCost, 0);
  const totalThreadPaid = monthThreads.reduce((sum, t) => sum + t.paidAmount, 0);
  const totalSupplierDue = monthThreads.reduce((sum, t) => sum + t.dueAmount, 0);

  const totalPayrollBill = monthPayrollRows.reduce((sum, p) => sum + getPayrollGrossBill(p), 0);
  const totalSalaryAndAdvancePaid = monthPayrollRows.reduce(
    (sum, p) => sum + getPayrollCashPaid(p),
    0
  );
  const totalSalaryRemaining = monthPayrollRows.reduce((sum, p) => {
    if (p.status === 'paid') return sum;
    return sum + Math.max(0, p.netPayable);
  }, 0);

  const totalCashExpense = totalDailyExpense + totalThreadPaid + totalSalaryAndAdvancePaid;
  const netCashProfit = totalCashIncome - totalCashExpense;
  const profitMarginPercent =
    totalCashIncome > 0 ? Math.round((netCashProfit / totalCashIncome) * 1000) / 10 : 0;

  const barChartData = [
    { name: 'নগদ আয়', amount: totalCashIncome, fill: '#059669' },
    { name: 'বেতন ও অগ্রিম', amount: totalSalaryAndAdvancePaid, fill: '#0f766e' },
    { name: 'সুতো ও কাঁচামাল', amount: totalThreadPaid, fill: '#4f46e5' },
    { name: 'গাড়ি ভাড়া', amount: totalTransportExpense, fill: '#d97706' },
    { name: 'বিদ্যুৎ ও অন্যান্য', amount: totalOtherDailyExpense, fill: '#e11d48' },
  ];

  const expensePieData = [
    { name: 'পরিশোধিত বেতন', value: totalSalaryAndAdvancePaid, color: '#0f766e' },
    { name: 'সুতো ও কাঁচামাল', value: totalThreadPaid, color: '#4f46e5' },
    { name: 'গাড়ি ভাড়া', value: totalTransportExpense, color: '#d97706' },
    { name: 'বিদ্যুৎ ও অন্যান্য', value: totalOtherDailyExpense, color: '#e11d48' },
  ].filter((item) => item.value > 0);

  // Unified recent live ledger
  const ledger: LedgerRow[] = [];

  for (const inc of monthIncomes) {
    ledger.push({
      id: `inc_${inc.id}`,
      date: inc.date,
      type: 'income',
      categoryLabel: 'পার্টি বিল আয়',
      title: inc.partyName,
      subtitle: `${inc.workDesc} · ${inc.paymentMethod}`,
      amount: inc.paidAmount,
      direction: 'in',
      dueAmount: inc.dueAmount,
    });
  }

  for (const exp of monthExpenses) {
    ledger.push({
      id: `exp_${exp.id}`,
      date: exp.date,
      type: 'expense',
      categoryLabel: exp.category,
      title: exp.description,
      subtitle: exp.paymentMethod,
      amount: exp.amount,
      direction: 'out',
    });
  }

  for (const thr of monthThreads) {
    ledger.push({
      id: `thr_${thr.id}`,
      date: thr.date,
      type: 'thread',
      categoryLabel: 'সুতো ও কাঁচামাল',
      title: thr.supplierName,
      subtitle: `${thr.threadType}${thr.colorCode ? ` (${thr.colorCode})` : ''} · ${thr.quantity} ${thr.unit}`,
      amount: thr.paidAmount,
      direction: 'out',
      dueAmount: thr.dueAmount,
    });
  }

  for (const pay of payrolls) {
    if (pay.monthKey !== monthKey) continue;
    const paidCash = getPayrollCashPaid(pay);
    if (paidCash <= 0) continue;
    ledger.push({
      id: `pay_${pay.id}`,
      date: pay.paidDate || `${monthKey}-01`,
      type: 'payroll',
      categoryLabel: pay.status === 'paid' ? 'বেতন পরিশোধ' : 'অগ্রিম বেতন',
      title: pay.staffName,
      subtitle: `${pay.role}${pay.machineNo ? ` · ${pay.machineNo}` : ''}`,
      amount: paidCash,
      direction: 'out',
    });
  }

  ledger.sort((a, b) => b.date.localeCompare(a.date));

  // Party-wise Receivable Due Summary (for selected month)
  const partyMap = new Map<string, PartyDueSummary>();
  for (const inc of monthIncomes) {
    const key = inc.partyName.trim();
    const prev = partyMap.get(key) ?? {
      partyName: key,
      totalBilled: 0,
      totalPaid: 0,
      totalDue: 0,
      orderCount: 0,
    };
    prev.totalBilled += inc.totalBill;
    prev.totalPaid += inc.paidAmount;
    prev.totalDue += inc.dueAmount;
    prev.orderCount += 1;
    partyMap.set(key, prev);
  }
  const partyDues = Array.from(partyMap.values()).sort((a, b) => b.totalDue - a.totalDue);

  // Supplier-wise Payable Due Summary (for selected month)
  const supplierMap = new Map<string, SupplierDueSummary>();
  for (const thr of monthThreads) {
    const key = thr.supplierName.trim();
    const prev = supplierMap.get(key) ?? {
      supplierName: key,
      totalCost: 0,
      totalPaid: 0,
      totalDue: 0,
      purchaseCount: 0,
    };
    prev.totalCost += thr.totalCost;
    prev.totalPaid += thr.paidAmount;
    prev.totalDue += thr.dueAmount;
    prev.purchaseCount += 1;
    supplierMap.set(key, prev);
  }
  const supplierDues = Array.from(supplierMap.values()).sort((a, b) => b.totalDue - a.totalDue);

  return {
    monthKey,
    totalCashIncome,
    totalBilledIncome,
    totalReceivableDue,
    totalDailyExpense,
    totalTransportExpense,
    totalOtherDailyExpense,
    totalThreadPaid,
    totalThreadCost,
    totalSupplierDue,
    totalPayrollBill,
    totalSalaryAndAdvancePaid,
    totalSalaryRemaining,
    totalCashExpense,
    netCashProfit,
    profitMarginPercent,
    barChartData,
    expensePieData,
    recentLedger: ledger,
    partyDues,
    supplierDues,
  };
}

/**
 * Generates an Excel-compatible UTF-8 with BOM (\uFEFF) CSV string so Bengali opens cleanly in Microsoft Excel.
 */
export function buildCsvWithBom(
  headers: string[],
  rows: Array<Array<string | number | undefined | null>>
): string {
  const escapeCell = (val: string | number | undefined | null): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = headers.map(escapeCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCell).join(','));
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  shortLabel: string;
  income: number;
  expense: number;
  profit: number;
}

const BN_SHORT_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

/**
 * Returns the previous N months (inclusive of anchorMonthKey) in chronological order.
 */
export function getTrailingMonthKeys(anchorMonthKey: string, count = 6): string[] {
  const [yStr, mStr] = anchorMonthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx)) {
    return [anchorMonthKey];
  }
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(year, monthIdx - i, 1);
    result.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return result;
}

/**
 * Computes a 6-month Income / Expense / Net Profit trend series ending at anchorMonthKey.
 */
export function computeMultiMonthTrend(
  anchorMonthKey: string,
  incomes: IncomeEntry[],
  expenses: ExpenseEntry[],
  threads: ThreadPurchase[],
  staff: StaffMember[],
  payrolls: PayrollRecord[],
  months = 6
): MonthlyTrendPoint[] {
  const keys = getTrailingMonthKeys(anchorMonthKey, months);
  return keys.map((mk) => {
    const summary = computeMonthlySummary(mk, incomes, expenses, threads, staff, payrolls);
    const [, mStr] = mk.split('-');
    const shortLabel = BN_SHORT_MONTHS[Number(mStr) - 1] || mk;
    return {
      monthKey: mk,
      shortLabel,
      income: summary.totalCashIncome,
      expense: summary.totalCashExpense,
      profit: summary.netCashProfit,
    };
  });
}

/**
 * Computes rounded percentage change vs previous value, returning null when previous is 0.
 */
export function computePercentDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Formats a clean plain-text Bengali bill summary suitable for WhatsApp / SMS sharing.
 */
export function buildPartyInvoiceText(
  factoryName: string,
  entry: IncomeEntry,
  formattedDate: string,
  formatCurrency: (n: number) => string
): string {
  const lines = [
    `*${factoryName}* — পার্টি বিল রসিদ`,
    `তারিখ: ${formattedDate}`,
    `পার্টি: ${entry.partyName}`,
    `কাজের বিবরণ: ${entry.workDesc}`,
  ];
  if (entry.pieces && entry.stitchesPerPiece && entry.ratePer1000Stitches) {
    lines.push(
      `হিসাব: ${entry.pieces} পিস × ${entry.stitchesPerPiece.toLocaleString('en-IN')} স্টিচ @ ${formatCurrency(entry.ratePer1000Stitches)}/১০০০`
    );
  }
  lines.push(`মোট বিল: ${formatCurrency(entry.totalBill)}`);
  lines.push(`নগদ জমা: ${formatCurrency(entry.paidAmount)}`);
  lines.push(
    entry.dueAmount > 0
      ? `বকেয়া: ${formatCurrency(entry.dueAmount)}`
      : `স্ট্যাটাস: সম্পূর্ণ পরিশোধিত`
  );
  return lines.join('\n');
}

/**
 * Computes order completion percentage clamped between 0 and 100.
 */
export function computeOrderProgressPercent(completedPieces: number, totalPieces: number): number {
  if (!Number.isFinite(totalPieces) || totalPieces <= 0) return 0;
  const safeCompleted = Number.isFinite(completedPieces) ? Math.max(0, completedPieces) : 0;
  return Math.min(100, Math.round((safeCompleted / totalPieces) * 100));
}

/**
 * Aggregates cash inflow, outflow, and net balance by payment channel for a selected month.
 */
export function computePaymentChannelBreakdown(
  monthIncomes: IncomeEntry[],
  monthExpenses: ExpenseEntry[],
  monthThreads: ThreadPurchase[],
  monthPayrollCashPaid: number
): Array<{ method: 'নগদ' | 'বিকাশ/নগদ' | 'ব্যাংক'; cashIn: number; cashOut: number; net: number }> {
  const methods: Array<'নগদ' | 'বিকাশ/নগদ' | 'ব্যাংক'> = ['নগদ', 'বিকাশ/নগদ', 'ব্যাংক'];
  const inMap = new Map<string, number>();
  const outMap = new Map<string, number>();

  for (const inc of monthIncomes) {
    if (inc.paymentHistory.length > 0) {
      for (const h of inc.paymentHistory) {
        inMap.set(h.method, (inMap.get(h.method) || 0) + h.amount);
      }
    } else if (inc.paidAmount > 0) {
      inMap.set(inc.paymentMethod, (inMap.get(inc.paymentMethod) || 0) + inc.paidAmount);
    }
  }

  for (const exp of monthExpenses) {
    outMap.set(exp.paymentMethod, (outMap.get(exp.paymentMethod) || 0) + exp.amount);
  }

  // Thread payments & payroll cash outflows default to নগদ when no channel is recorded
  const threadCash = monthThreads.reduce((s, t) => s + t.paidAmount, 0);
  outMap.set('নগদ', (outMap.get('নগদ') || 0) + threadCash + monthPayrollCashPaid);

  return methods.map((method) => {
    const cashIn = inMap.get(method) || 0;
    const cashOut = outMap.get(method) || 0;
    return { method, cashIn, cashOut, net: cashIn - cashOut };
  });
}

/**
 * Aggregates ALL-TIME party ledger across all months sorted by highest due first.
 */
export function computeAllTimePartyLedgers(incomes: IncomeEntry[]): PartyDueSummary[] {
  const map = new Map<string, PartyDueSummary>();
  for (const inc of incomes) {
    const key = inc.partyName.trim();
    if (!key) continue;
    const prev = map.get(key) ?? {
      partyName: key,
      totalBilled: 0,
      totalPaid: 0,
      totalDue: 0,
      orderCount: 0,
    };
    prev.totalBilled += inc.totalBill;
    prev.totalPaid += inc.paidAmount;
    prev.totalDue += inc.dueAmount;
    prev.orderCount += 1;
    map.set(key, prev);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.totalDue - a.totalDue || b.totalBilled - a.totalBilled
  );
}

/**
 * Aggregates ALL-TIME supplier ledger across all months sorted by highest due first.
 */
export function computeAllTimeSupplierLedgers(threads: ThreadPurchase[]): SupplierDueSummary[] {
  const map = new Map<string, SupplierDueSummary>();
  for (const thr of threads) {
    const key = thr.supplierName.trim();
    if (!key) continue;
    const prev = map.get(key) ?? {
      supplierName: key,
      totalCost: 0,
      totalPaid: 0,
      totalDue: 0,
      purchaseCount: 0,
    };
    prev.totalCost += thr.totalCost;
    prev.totalPaid += thr.paidAmount;
    prev.totalDue += thr.dueAmount;
    prev.purchaseCount += 1;
    map.set(key, prev);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.totalDue - a.totalDue || b.totalCost - a.totalCost
  );
}

/**
 * Formats a clean plain-text Bengali payslip summary for WhatsApp / SMS sharing.
 */
export function buildPayslipText(
  factoryName: string,
  monthLabel: string,
  record: PayrollRecord,
  formatCurrency: (n: number) => string
): string {
  return [
    `*${factoryName}* — মাসিক বেতন স্লিপ (${monthLabel})`,
    `নাম: ${record.staffName} (${record.role})`,
    record.machineNo ? `মেশিন/ফ্লোর: ${record.machineNo}` : null,
    `মূল বেতন: ${formatCurrency(record.baseSalary)}`,
    `ওভারটাইম: +${formatCurrency(record.overtimeAmount)}`,
    record.bonusAmount > 0 ? `বোনাস: +${formatCurrency(record.bonusAmount)}` : null,
    `অগ্রিম কর্তন: -${formatCurrency(record.advanceDeducted)}`,
    `নিট প্রদেয়: ${formatCurrency(record.netPayable)}`,
    `স্ট্যাটাস: ${record.status === 'paid' ? 'পরিশোধিত' : 'বাকি'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Formats a polite Bengali party due reminder message for WhatsApp.
 */
export function buildPartyDueReminderText(
  factoryName: string,
  party: PartyDueSummary,
  formatCurrency: (n: number) => string
): string {
  return [
    `আসসালামু আলাইকুম,`,
    `*${factoryName}* থেকে বকেয়া হিসাবের বিবরণী:`,
    `পার্টি: ${party.partyName}`,
    `মোট বিল (${party.orderCount} টি অর্ডার): ${formatCurrency(party.totalBilled)}`,
    `মোট পরিশোধ: ${formatCurrency(party.totalPaid)}`,
    `বর্তমান বকেয়া: ${formatCurrency(party.totalDue)}`,
    `সুবিধামতো বকেয়া পরিশোধের অনুরোধ রইলো। ধন্যবাদ।`,
  ].join('\n');
}


