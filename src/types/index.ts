export type UserRole = 'owner' | 'manager';

export type PaymentMethod = 'নগদ' | 'বিকাশ/নগদ' | 'ব্যাংক';

export type ExpenseCategory =
  | 'গাড়ি ভাড়া'
  | 'বিদ্যুৎ ও জেনারেটর'
  | 'মেশিন মেরামত'
  | 'কারখানা ভাড়া'
  | 'আপ্যায়ন ও অন্যান্য';

export type ThreadUnit = 'কোন' | 'বক্স' | 'রোল' | 'কেজি';

export type StaffGroup = 'অপারেটর' | 'কর্মচারী';

export type StaffShift = 'দিন' | 'রাত' | 'জেনারেল';

export type PayrollStatus = 'paid' | 'unpaid';

export type OrderStatus = 'অপেক্ষমান' | 'চলমান' | 'সম্পন্ন' | 'ডেলিভারি';

export type AppTab =
  | 'dashboard'
  | 'orders'
  | 'incomes'
  | 'expenses'
  | 'threads'
  | 'parties'
  | 'payroll'
  | 'reports'
  | 'settings';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface PaymentHistoryItem {
  date: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
}

export interface IncomeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  partyName: string;
  workDesc: string;
  pieces?: number;
  stitchesPerPiece?: number;
  ratePer1000Stitches?: number;
  totalBill: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentHistory: PaymentHistoryItem[];
  createdBy: string;
  createdAt: string;
}

export interface ExpenseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  createdBy: string;
  createdAt: string;
}

export interface ThreadPurchase {
  id: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  supplierName: string;
  threadType: string;
  colorCode: string;
  unit: ThreadUnit;
  quantity: number;
  unitRate: number;
  totalCost: number;
  paidAmount: number;
  dueAmount: number;
  createdBy: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  group: StaffGroup;
  role: string;
  phone: string;
  machineNo: string;
  shift: StaffShift;
  baseSalary: number;
  active: boolean;
  createdAt: string;
}

export interface PayrollRecord {
  id: string; // `${monthKey}_${staffId}`
  monthKey: string;
  staffId: string;
  staffName: string;
  group: StaffGroup;
  role: string;
  machineNo: string;
  baseSalary: number;
  overtimeAmount: number;
  bonusAmount: number;
  advanceDeducted: number;
  netPayable: number;
  status: PayrollStatus;
  paidDate: string;
  updatedAt: string;
}

export interface ProductionOrder {
  id: string;
  orderDate: string; // YYYY-MM-DD
  deliveryDate: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  partyName: string;
  designName: string;
  machineNo: string;
  operatorName: string;
  totalPieces: number;
  completedPieces: number;
  stitchesPerPiece: number;
  ratePer1000Stitches: number;
  estimatedBill: number;
  status: OrderStatus;
  billed: boolean;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface LedgerRow {
  id: string;
  date: string;
  type: 'income' | 'expense' | 'thread' | 'payroll';
  categoryLabel: string;
  title: string;
  subtitle: string;
  amount: number;
  direction: 'in' | 'out';
  dueAmount?: number;
}

export interface PartyDueSummary {
  partyName: string;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  orderCount: number;
}

export interface SupplierDueSummary {
  supplierName: string;
  totalCost: number;
  totalPaid: number;
  totalDue: number;
  purchaseCount: number;
}

export interface PaymentChannelSummary {
  method: PaymentMethod;
  cashIn: number;
  cashOut: number;
  net: number;
}

export interface MonthlySummary {
  monthKey: string;
  totalCashIncome: number;
  totalBilledIncome: number;
  totalReceivableDue: number;
  totalDailyExpense: number;
  totalTransportExpense: number;
  totalOtherDailyExpense: number;
  totalThreadPaid: number;
  totalThreadCost: number;
  totalSupplierDue: number;
  totalPayrollBill: number;
  totalSalaryAndAdvancePaid: number;
  totalSalaryRemaining: number;
  totalCashExpense: number;
  netCashProfit: number;
  profitMarginPercent: number;
  barChartData: Array<{ name: string; amount: number; fill: string }>;
  expensePieData: Array<{ name: string; value: number; color: string }>;
  recentLedger: LedgerRow[];
  partyDues: PartyDueSummary[];
  supplierDues: SupplierDueSummary[];
}

export const PAYMENT_METHODS: PaymentMethod[] = ['নগদ', 'বিকাশ/নগদ', 'ব্যাংক'];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'গাড়ি ভাড়া',
  'বিদ্যুৎ ও জেনারেটর',
  'মেশিন মেরামত',
  'কারখানা ভাড়া',
  'আপ্যায়ন ও অন্যান্য',
];

export const THREAD_UNITS: ThreadUnit[] = ['কোন', 'বক্স', 'রোল', 'কেজি'];

export const THREAD_TYPES: string[] = [
  'ভিসকস',
  'পলিয়েস্টার',
  'জরি',
  'ববিন',
  'বাকরাম/পেপার',
  'অন্যান্য কাঁচামাল',
];

export const STAFF_GROUPS: StaffGroup[] = ['অপারেটর', 'কর্মচারী'];

export const STAFF_SHIFTS: StaffShift[] = ['দিন', 'রাত', 'জেনারেল'];

export const ORDER_STATUSES: OrderStatus[] = ['অপেক্ষমান', 'চলমান', 'সম্পন্ন', 'ডেলিভারি'];
