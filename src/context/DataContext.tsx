import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collectIncomeDueDoc,
  createExpenseDoc,
  createIncomeDoc,
  createStaffDoc,
  createThreadDoc,
  deleteExpenseDoc,
  deleteIncomeDoc,
  deleteStaffDoc,
  deleteThreadDoc,
  paySupplierDueDoc,
  subscribeExpenses,
  subscribeFactoryName,
  subscribeIncomes,
  subscribePayroll,
  subscribeStaff,
  subscribeThreads,
  subscribeUsers,
  updateFactoryNameDoc,
  updateStaffDoc,
  updateUserRoleDoc,
  upsertPayrollDoc,
  type NewExpenseInput,
  type NewIncomeInput,
  type NewThreadInput,
  type StaffInput,
} from '../firebase/services';
import type {
  ExpenseEntry,
  IncomeEntry,
  MonthlySummary,
  PaymentHistoryItem,
  PayrollRecord,
  StaffMember,
  ThreadPurchase,
  UserProfile,
  UserRole,
} from '../types';
import {
  buildMonthlyPayrollRows,
  calculateDue,
  calculatePayrollNetPayable,
  computeMonthlySummary,
} from '../utils/calculations';
import { createDemoDataset, type DemoDataset } from '../utils/demoData';
import { getCurrentMonthKey, getMonthKeyFromDate, getTodayIso } from '../utils/formatters';
import { useAuth } from './AuthContext';

const DEMO_DATA_STORAGE_KEY = 'embroidery_hisab_demo_data_v1';

interface DataContextValue {
  selectedMonth: string;
  setSelectedMonth: (monthKey: string) => void;
  factoryName: string;
  loadingData: boolean;
  users: UserProfile[];
  incomes: IncomeEntry[];
  expenses: ExpenseEntry[];
  threads: ThreadPurchase[];
  staff: StaffMember[];
  payrolls: PayrollRecord[];
  monthIncomes: IncomeEntry[];
  monthExpenses: ExpenseEntry[];
  monthThreads: ThreadPurchase[];
  monthPayrollRows: PayrollRecord[];
  summary: MonthlySummary;

  addIncome: (input: NewIncomeInput) => Promise<void>;
  collectIncomeDue: (entry: IncomeEntry, payment: PaymentHistoryItem) => Promise<void>;
  deleteIncome: (id: string) => Promise<void>;

  addExpense: (input: NewExpenseInput) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  addThread: (input: NewThreadInput) => Promise<void>;
  paySupplierDue: (entry: ThreadPurchase, payAmount: number) => Promise<void>;
  deleteThread: (id: string) => Promise<void>;

  addStaff: (input: StaffInput) => Promise<void>;
  editStaff: (id: string, input: StaffInput) => Promise<void>;
  deleteStaff: (id: string) => Promise<void>;

  updatePayrollRecord: (
    record: PayrollRecord,
    patch: Partial<Pick<PayrollRecord, 'overtimeAmount' | 'bonusAmount' | 'advanceDeducted' | 'status' | 'paidDate'>>
  ) => Promise<void>;

  updateUserRole: (uid: string, role: UserRole) => Promise<void>;
  updateFactoryName: (name: string) => Promise<void>;
  resetDemoData: () => void;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

function loadDemoDataset(): DemoDataset {
  try {
    const raw = localStorage.getItem(DEMO_DATA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDataset;
      if (parsed && Array.isArray(parsed.incomes) && Array.isArray(parsed.staff)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh seed data
  }
  const fresh = createDemoDataset();
  localStorage.setItem(DEMO_DATA_STORAGE_KEY, JSON.stringify(fresh));
  return fresh;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, isDemoMode, isOwner } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [loadingData, setLoadingData] = useState(true);

  const [factoryName, setFactoryName] = useState('এমব্রয়ডারি হিসাব');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [incomes, setIncomes] = useState<IncomeEntry[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [threads, setThreads] = useState<ThreadPurchase[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);

  const persistDemo = useCallback(
    (updater: (prev: DemoDataset) => DemoDataset) => {
      const current: DemoDataset = {
        factoryName,
        users,
        incomes,
        expenses,
        threads,
        staff,
        payrolls,
      };
      const next = updater(current);
      setFactoryName(next.factoryName);
      setUsers(next.users);
      setIncomes(next.incomes);
      setExpenses(next.expenses);
      setThreads(next.threads);
      setStaff(next.staff);
      setPayrolls(next.payrolls);
      localStorage.setItem(DEMO_DATA_STORAGE_KEY, JSON.stringify(next));
    },
    [factoryName, users, incomes, expenses, threads, staff, payrolls]
  );

  useEffect(() => {
    if (!user) {
      setLoadingData(false);
      return;
    }

    if (isDemoMode) {
      const seed = loadDemoDataset();
      setFactoryName(seed.factoryName);
      setUsers(seed.users);
      setIncomes(seed.incomes);
      setExpenses(seed.expenses);
      setThreads(seed.threads);
      setStaff(seed.staff);
      setPayrolls(seed.payrolls);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    let loadedCount = 0;
    const expectedStreams = 5;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= expectedStreams) {
        setLoadingData(false);
      }
    };

    const unsubs: Array<() => void> = [];
    unsubs.push(subscribeFactoryName(setFactoryName));
    unsubs.push(
      subscribeIncomes((data) => {
        setIncomes(data);
        markLoaded();
      })
    );
    unsubs.push(
      subscribeExpenses((data) => {
        setExpenses(data);
        markLoaded();
      })
    );
    unsubs.push(
      subscribeThreads((data) => {
        setThreads(data);
        markLoaded();
      })
    );
    unsubs.push(
      subscribeStaff((data) => {
        setStaff(data);
        markLoaded();
      })
    );
    unsubs.push(
      subscribePayroll((data) => {
        setPayrolls(data);
        markLoaded();
      })
    );

    if (isOwner) {
      unsubs.push(
        subscribeUsers(setUsers, () => {
          // Handled inside handleFirestoreError
        })
      );
    } else {
      setUsers([user]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, isDemoMode, isOwner]);

  const monthIncomes = useMemo(
    () => incomes.filter((i) => i.monthKey === selectedMonth),
    [incomes, selectedMonth]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.monthKey === selectedMonth),
    [expenses, selectedMonth]
  );
  const monthThreads = useMemo(
    () => threads.filter((t) => t.monthKey === selectedMonth),
    [threads, selectedMonth]
  );
  const monthPayrollRows = useMemo(
    () => buildMonthlyPayrollRows(selectedMonth, staff, payrolls),
    [selectedMonth, staff, payrolls]
  );

  const summary = useMemo(
    () => computeMonthlySummary(selectedMonth, incomes, expenses, threads, staff, payrolls),
    [selectedMonth, incomes, expenses, threads, staff, payrolls]
  );

  const addIncome = useCallback(
    async (input: NewIncomeInput) => {
      if (!user) return;
      if (isDemoMode) {
        const totalBill = Math.max(0, Math.round(input.totalBill));
        const paidAmount = Math.min(totalBill, Math.max(0, Math.round(input.paidAmount)));
        const dueAmount = calculateDue(totalBill, paidAmount);
        const newItem: IncomeEntry = {
          id: `inc_${Date.now()}`,
          date: input.date,
          monthKey: getMonthKeyFromDate(input.date),
          partyName: input.partyName.trim(),
          workDesc: input.workDesc.trim(),
          pieces: input.pieces,
          stitchesPerPiece: input.stitchesPerPiece,
          ratePer1000Stitches: input.ratePer1000Stitches,
          totalBill,
          paidAmount,
          dueAmount,
          paymentMethod: input.paymentMethod,
          paymentHistory:
            paidAmount > 0
              ? [{ date: input.date, amount: paidAmount, method: input.paymentMethod }]
              : [],
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        };
        persistDemo((prev) => ({
          ...prev,
          incomes: [newItem, ...prev.incomes].sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await createIncomeDoc(input, user.uid);
    },
    [user, isDemoMode, persistDemo]
  );

  const collectIncomeDue = useCallback(
    async (entry: IncomeEntry, payment: PaymentHistoryItem) => {
      if (isDemoMode) {
        const addAmount = Math.max(0, Math.round(payment.amount));
        const newPaid = Math.min(entry.totalBill, entry.paidAmount + addAmount);
        const newDue = calculateDue(entry.totalBill, newPaid);
        persistDemo((prev) => ({
          ...prev,
          incomes: prev.incomes.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  paidAmount: newPaid,
                  dueAmount: newDue,
                  paymentHistory: [...item.paymentHistory, { ...payment, amount: addAmount }],
                }
              : item
          ),
        }));
        return;
      }
      await collectIncomeDueDoc(entry, payment);
    },
    [isDemoMode, persistDemo]
  );

  const deleteIncome = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          incomes: prev.incomes.filter((i) => i.id !== id),
        }));
        return;
      }
      await deleteIncomeDoc(id);
    },
    [isDemoMode, persistDemo]
  );

  const addExpense = useCallback(
    async (input: NewExpenseInput) => {
      if (!user) return;
      if (isDemoMode) {
        const newItem: ExpenseEntry = {
          id: `exp_${Date.now()}`,
          date: input.date,
          monthKey: getMonthKeyFromDate(input.date),
          category: input.category,
          description: input.description.trim(),
          amount: Math.max(1, Math.round(input.amount)),
          paymentMethod: input.paymentMethod,
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        };
        persistDemo((prev) => ({
          ...prev,
          expenses: [newItem, ...prev.expenses].sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await createExpenseDoc(input, user.uid);
    },
    [user, isDemoMode, persistDemo]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== id),
        }));
        return;
      }
      await deleteExpenseDoc(id);
    },
    [isDemoMode, persistDemo]
  );

  const addThread = useCallback(
    async (input: NewThreadInput) => {
      if (!user) return;
      if (isDemoMode) {
        const totalCost = Math.max(0, Math.round(input.totalCost));
        const paidAmount = Math.min(totalCost, Math.max(0, Math.round(input.paidAmount)));
        const dueAmount = calculateDue(totalCost, paidAmount);
        const newItem: ThreadPurchase = {
          id: `thr_${Date.now()}`,
          date: input.date,
          monthKey: getMonthKeyFromDate(input.date),
          supplierName: input.supplierName.trim(),
          threadType: input.threadType.trim(),
          colorCode: input.colorCode.trim(),
          unit: input.unit,
          quantity: Number(input.quantity),
          unitRate: Number(input.unitRate),
          totalCost,
          paidAmount,
          dueAmount,
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        };
        persistDemo((prev) => ({
          ...prev,
          threads: [newItem, ...prev.threads].sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await createThreadDoc(input, user.uid);
    },
    [user, isDemoMode, persistDemo]
  );

  const paySupplierDue = useCallback(
    async (entry: ThreadPurchase, payAmount: number) => {
      if (isDemoMode) {
        const addAmount = Math.max(0, Math.round(payAmount));
        const newPaid = Math.min(entry.totalCost, entry.paidAmount + addAmount);
        const newDue = calculateDue(entry.totalCost, newPaid);
        persistDemo((prev) => ({
          ...prev,
          threads: prev.threads.map((item) =>
            item.id === entry.id
              ? { ...item, paidAmount: newPaid, dueAmount: newDue }
              : item
          ),
        }));
        return;
      }
      await paySupplierDueDoc(entry, payAmount);
    },
    [isDemoMode, persistDemo]
  );

  const deleteThread = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          threads: prev.threads.filter((t) => t.id !== id),
        }));
        return;
      }
      await deleteThreadDoc(id);
    },
    [isDemoMode, persistDemo]
  );

  const addStaff = useCallback(
    async (input: StaffInput) => {
      if (isDemoMode) {
        const newMember: StaffMember = {
          id: `stf_${Date.now()}`,
          ...input,
          name: input.name.trim(),
          role: input.role.trim(),
          phone: input.phone.trim(),
          machineNo: input.machineNo.trim(),
          baseSalary: Math.max(0, Math.round(input.baseSalary)),
          createdAt: new Date().toISOString(),
        };
        persistDemo((prev) => ({
          ...prev,
          staff: [...prev.staff, newMember],
        }));
        return;
      }
      await createStaffDoc(input);
    },
    [isDemoMode, persistDemo]
  );

  const editStaff = useCallback(
    async (id: string, input: StaffInput) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          staff: prev.staff.map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...input,
                  name: input.name.trim(),
                  role: input.role.trim(),
                  phone: input.phone.trim(),
                  machineNo: input.machineNo.trim(),
                  baseSalary: Math.max(0, Math.round(input.baseSalary)),
                }
              : m
          ),
        }));
        return;
      }
      await updateStaffDoc(id, input);
    },
    [isDemoMode, persistDemo]
  );

  const deleteStaff = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          staff: prev.staff.filter((m) => m.id !== id),
        }));
        return;
      }
      await deleteStaffDoc(id);
    },
    [isDemoMode, persistDemo]
  );

  const updatePayrollRecord = useCallback(
    async (
      record: PayrollRecord,
      patch: Partial<
        Pick<PayrollRecord, 'overtimeAmount' | 'bonusAmount' | 'advanceDeducted' | 'status' | 'paidDate'>
      >
    ) => {
      if (isDemoMode) {
        const overtimeAmount = Math.max(0, Math.round(patch.overtimeAmount ?? record.overtimeAmount));
        const bonusAmount = Math.max(0, Math.round(patch.bonusAmount ?? record.bonusAmount));
        const advanceDeducted = Math.max(0, Math.round(patch.advanceDeducted ?? record.advanceDeducted));
        const status = patch.status ?? record.status;
        const paidDate =
          status === 'paid' ? patch.paidDate || record.paidDate || getTodayIso() : '';
        const netPayable = calculatePayrollNetPayable(
          record.baseSalary,
          overtimeAmount,
          bonusAmount,
          advanceDeducted
        );

        const updated: PayrollRecord = {
          ...record,
          id: `${record.monthKey}_${record.staffId}`,
          overtimeAmount,
          bonusAmount,
          advanceDeducted,
          netPayable,
          status,
          paidDate,
          updatedAt: new Date().toISOString(),
        };

        persistDemo((prev) => {
          const exists = prev.payrolls.some((p) => p.id === updated.id);
          return {
            ...prev,
            payrolls: exists
              ? prev.payrolls.map((p) => (p.id === updated.id ? updated : p))
              : [...prev.payrolls, updated],
          };
        });
        return;
      }
      await upsertPayrollDoc(record, patch);
    },
    [isDemoMode, persistDemo]
  );

  const updateUserRole = useCallback(
    async (uid: string, role: UserRole) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.uid === uid ? { ...u, role } : u)),
        }));
        return;
      }
      await updateUserRoleDoc(uid, role);
    },
    [isDemoMode, persistDemo]
  );

  const updateFactoryName = useCallback(
    async (name: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({ ...prev, factoryName: name.trim() || 'এমব্রয়ডারি হিসাব' }));
        return;
      }
      await updateFactoryNameDoc(name);
    },
    [isDemoMode, persistDemo]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createDemoDataset();
    localStorage.setItem(DEMO_DATA_STORAGE_KEY, JSON.stringify(fresh));
    setFactoryName(fresh.factoryName);
    setUsers(fresh.users);
    setIncomes(fresh.incomes);
    setExpenses(fresh.expenses);
    setThreads(fresh.threads);
    setStaff(fresh.staff);
    setPayrolls(fresh.payrolls);
  }, []);

  return (
    <DataContext.Provider
      value={{
        selectedMonth,
        setSelectedMonth,
        factoryName,
        loadingData,
        users,
        incomes,
        expenses,
        threads,
        staff,
        payrolls,
        monthIncomes,
        monthExpenses,
        monthThreads,
        monthPayrollRows,
        summary,
        addIncome,
        collectIncomeDue,
        deleteIncome,
        addExpense,
        deleteExpense,
        addThread,
        paySupplierDue,
        deleteThread,
        addStaff,
        editStaff,
        deleteStaff,
        updatePayrollRecord,
        updateUserRole,
        updateFactoryName,
        resetDemoData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
