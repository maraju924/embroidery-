import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvWithBom,
  calculateDue,
  calculatePayrollNetPayable,
  calculateStitchBill,
  calculateThreadTotal,
  computeMonthlySummary,
  getPayrollCashPaid,
} from './calculations';
import { formatDateBD, formatIndianNumber, formatTaka } from './formatters';
import { createDemoDataset } from './demoData';

test('South Asian number and Taka formatting', () => {
  assert.equal(formatIndianNumber(500), '500');
  assert.equal(formatIndianNumber(1500), '1,500');
  assert.equal(formatIndianNumber(150000), '1,50,000');
  assert.equal(formatIndianNumber(12345678), '1,23,45,678');
  assert.equal(formatTaka(150000), '৳ 1,50,000');
  assert.equal(formatTaka(-4500), '-৳ 4,500');
  assert.equal(formatDateBD('2026-11-27'), '27/11/2026');
});

test('Stitch-rate calculator computes exact total bill', () => {
  // (100 pieces * 15,000 stitches / 1000) * 12 = 1500 * 12 = 18000
  assert.equal(calculateStitchBill(100, 15000, 12), 18000);
  // (350 * 18000 / 1000) * 12 = 6300 * 12 = 75600
  assert.equal(calculateStitchBill(350, 18000, 12), 75600);
  assert.equal(calculateStitchBill(0, 15000, 12), 0);
  assert.equal(calculateStitchBill(-5, 15000, 12), 0);
});

test('Thread purchase total and due calculation', () => {
  assert.equal(calculateThreadTotal(80, 185), 14800);
  assert.equal(calculateDue(14800, 10000), 4800);
  assert.equal(calculateDue(10000, 12000), 0);
});

test('Payroll net payable and cash outflow calculation', () => {
  // Base 18000 + OT 3200 + Bonus 1000 - Advance 4000 = 18200 net payable
  assert.equal(calculatePayrollNetPayable(18000, 3200, 1000, 4000), 18200);

  // Unpaid record with mid-month advance 3000 -> cash outflow is 3000
  assert.equal(
    getPayrollCashPaid({
      baseSalary: 16000,
      overtimeAmount: 2400,
      bonusAmount: 0,
      advanceDeducted: 3000,
      status: 'unpaid',
    }),
    3000
  );

  // Paid record -> cash outflow is full gross (18000 + 3200 + 1000 = 22200)
  assert.equal(
    getPayrollCashPaid({
      baseSalary: 18000,
      overtimeAmount: 3200,
      bonusAmount: 1000,
      advanceDeducted: 4000,
      status: 'paid',
    }),
    22200
  );
});

test('Monthly summary aggregates KPIs, dues, transport, and P&L accurately', () => {
  const demo = createDemoDataset();
  const currMonth = demo.incomes[0].monthKey;
  const summary = computeMonthlySummary(
    currMonth,
    demo.incomes,
    demo.expenses,
    demo.threads,
    demo.staff,
    demo.payrolls
  );

  // Cash income: 55000 + 98000 + 25000 + 64000 = 242000
  assert.equal(summary.totalCashIncome, 242000);
  // Receivable due: 20600 + 0 + 16600 + 0 = 37200
  assert.equal(summary.totalReceivableDue, 37200);
  // Transport: 1800 + 650 = 2450
  assert.equal(summary.totalTransportExpense, 2450);
  // Total daily expense: 1800 + 650 + 16500 + 4200 + 28000 + 1450 = 52600
  assert.equal(summary.totalDailyExpense, 52600);
  // Thread paid: 10000 + 11400 + 4200 = 25600; due: 4800 + 3000 = 7800
  assert.equal(summary.totalThreadPaid, 25600);
  assert.equal(summary.totalSupplierDue, 7800);
  // Payroll cash paid: paid(stf_1: 22200) + unpaid advance(stf_2: 3000) + unpaid advance(stf_3: 2000) + paid(stf_4: 21500) + unpaid advance(stf_5: 1500) = 50200
  assert.equal(summary.totalSalaryAndAdvancePaid, 50200);
  // Total cash expense: 52600 + 25600 + 50200 = 128400
  assert.equal(summary.totalCashExpense, 128400);
  // Net profit: 242000 - 128400 = 113600
  assert.equal(summary.netCashProfit, 113600);
  assert.ok(summary.recentLedger.length > 0);
});

test('CSV export prepends UTF-8 BOM and escapes commas/quotes cleanly', () => {
  const csv = buildCsvWithBom(['তারিখ', 'পার্টি', 'মোট বিল'], [
    ['27/11/2026', 'আরাফাত, "রয়েল" ফ্যাশন', 75600],
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"আরাফাত, ""রয়েল"" ফ্যাশন"'));
});
