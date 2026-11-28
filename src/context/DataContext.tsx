import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collectIncomeDueDoc,
  createExpenseDoc,
  createIncomeDoc,
  createOrderDoc,
  createStaffDoc,
  createThreadDoc,
  deleteExpenseDoc,
  deleteIncomeDoc,
  deleteOrderDoc,
  deleteStaffDoc,
  deleteThreadDoc,
  paySupplierDueDoc,
  subscribeExpenses,
  subscribeFactoryName,
  subscribeIncomes,
  subscribeOrders,
  subscribePayroll,
  subscribeStaff,
  subscribeThreads,
  subscribeUsers,
  updateExpenseDoc,
  updateFactoryNameDoc,
  updateIncomeDoc,
  updateOrderProgressDoc,
  updateStaffDoc,
  updateThreadDoc,
  updateUserRoleDoc,
  upsertPayrollDoc,
  type NewExpenseInput,
  type NewIncomeInput,
  type NewOrderInput,
  type NewThreadInput,
  type StaffInput,
} from '../firebase/services';
import type {
  ExpenseEntry,
  IncomeEntry,
  MonthlySummary,
  PaymentHistoryItem,
  PaymentMethod,
  PayrollRecord,
  ProductionOrder,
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

const DEMO_DATA_STORAGE_KEY = 'embroidery_hisab_demo_data_v2';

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
  orders: ProductionOrder[];
  monthIncomes: IncomeEntry[];
  monthExpenses: ExpenseEntry[];
  monthThreads: ThreadPurchase[];
  monthPayrollRows: PayrollRecord[];
  monthOrders: ProductionOrder[];
  knownParties: string[];
  knownSuppliers: string[];
  knownMachines: string[];
  summary: MonthlySummary;

  addIncome: (input: NewIncomeInput) => Promise<void>;
  updateIncome: (entry: IncomeEntry, input: NewIncomeInput) => Promise<void>;
  collectIncomeDue: (entry: IncomeEntry, payment: PaymentHistoryItem) => Promise<void>;
  deleteIncome: (id: string) => Promise<void>;

  addExpense: (input: NewExpenseInput) => Promise<void>;
  updateExpense: (id: string, input: NewExpenseInput) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  addThread: (input: NewThreadInput) => Promise<void>;
  updateThread: (id: string, input: NewThreadInput) => Promise<void>;
  paySupplierDue: (entry: ThreadPurchase, payAmount: number) => Promise<void>;
  deleteThread: (id: string) => Promise<void>;

  addStaff: (input: StaffInput) => Promise<void>;
  editStaff: (id: string, input: StaffInput) => Promise<void>;
  deleteStaff: (id: string) => Promise<void>;

  updatePayrollRecord: (
    record: PayrollRecord,
    patch: Partial<
      Pick<PayrollRecord, 'overtimeAmount' | 'bonusAmount' | 'advanceDeducted' | 'status' | 'paidDate'>
    >
  ) => Promise<void>;

  addOrder: (input: NewOrderInput) => Promise<void>;
  updateOrderProgress: (
    order: ProductionOrder,
    patch: Partial<
      Pick<ProductionOrder, 'completedPieces' | 'status' | 'billed' | 'machineNo' | 'operatorName' | 'notes'>
    >
  ) => Promise<void>;
  convertOrderToBill: (
    order: ProductionOrder,
    paidAmount: number,
    paymentMethod: PaymentMethod
  ) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;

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
      if (
        parsed &&
        Array.isArray(parsed.incomes) &&
        Array.isArray(parsed.staff) &&
        Array.isArray(parsed.orders)
      ) {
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
  const [orders, setOrders] = useState<ProductionOrder[]>([]);

  const demoDatasetRef = useRef<DemoDataset | null>(null);

  const applyDemoState = useCallback((next: DemoDataset) => {
    demoDatasetRef.current = next;
    setFactoryName(next.factoryName);
    setUsers(next.users);
    setIncomes(next.incomes);
    setExpenses(next.expenses);
    setThreads(next.threads);
    setStaff(next.staff);
    setPayrolls(next.payrolls);
    setOrders(next.orders);
  }, []);

  const persistDemo = useCallback(
    (updater: (prev: DemoDataset) => DemoDataset) => {
      const current: DemoDataset = demoDatasetRef.current ?? loadDemoDataset();
      const next = updater(current);
      applyDemoState(next);
      localStorage.setItem(DEMO_DATA_STORAGE_KEY, JSON.stringify(next));
    },
    [applyDemoState]
  );

  useEffect(() => {
    if (!user) {
      setLoadingData(false);
      return;
    }

    if (isDemoMode) {
      const seed = loadDemoDataset();
      applyDemoState(seed);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    let loadedCount = 0;
    const expectedStreams = 6;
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
    unsubs.push(
      subscribeOrders((data) => {
        setOrders(data);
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
  const monthOrders = useMemo(
    () => orders.filter((o) => o.monthKey === selectedMonth),
    [orders, selectedMonth]
  );

  // Smart autocomplete lists across all records
  const knownParties = useMemo(() => {
    const set = new Set<string>();
    incomes.forEach((i) => {
      if (i.partyName.trim()) set.add(i.partyName.trim());
    });
    orders.forEach((o) => {
      if (o.partyName.trim()) set.add(o.partyName.trim());
    });
    return Array.from(set).sort();
  }, [incomes, orders]);

  const knownSuppliers = useMemo(() => {
    const set = new Set<string>();
    threads.forEach((t) => {
      if (t.supplierName.trim()) set.add(t.supplierName.trim());
    });
    return Array.from(set).sort();
  }, [threads]);

  const knownMachines = useMemo(() => {
    const set = new Set<string>();
    staff.forEach((s) => {
      if (s.machineNo.trim()) set.add(s.machineNo.trim());
    });
    orders.forEach((o) => {
      if (o.machineNo.trim()) set.add(o.machineNo.trim());
    });
    return Array.from(set).sort();
  }, [staff, orders]);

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

  const updateIncome = useCallback(
    async (entry: IncomeEntry, input: NewIncomeInput) => {
      if (isDemoMode) {
        const totalBill = Math.max(0, Math.round(input.totalBill));
        const paidAmount = Math.min(totalBill, Math.max(0, Math.round(input.paidAmount)));
        const dueAmount = calculateDue(totalBill, paidAmount);
        persistDemo((prev) => ({
          ...prev,
          incomes: prev.incomes
            .map((item) =>
              item.id === entry.id
                ? {
                    ...item,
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
                  }
                : item
            )
            .sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await updateIncomeDoc(entry, input);
    },
    [isDemoMode, persistDemo]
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

  const updateExpense = useCallback(
    async (id: string, input: NewExpenseInput) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          expenses: prev.expenses
            .map((item) =>
              item.id === id
                ? {
                    ...item,
                    date: input.date,
                    monthKey: getMonthKeyFromDate(input.date),
                    category: input.category,
                    description: input.description.trim(),
                    amount: Math.max(1, Math.round(input.amount)),
                    paymentMethod: input.paymentMethod,
                  }
                : item
            )
            .sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await updateExpenseDoc(id, input);
    },
    [isDemoMode, persistDemo]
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

  const updateThread = useCallback(
    async (id: string, input: NewThreadInput) => {
      if (isDemoMode) {
        const totalCost = Math.max(0, Math.round(input.totalCost));
        const paidAmount = Math.min(totalCost, Math.max(0, Math.round(input.paidAmount)));
        const dueAmount = calculateDue(totalCost, paidAmount);
        persistDemo((prev) => ({
          ...prev,
          threads: prev.threads
            .map((item) =>
              item.id === id
                ? {
                    ...item,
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
                  }
                : item
            )
            .sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      }
      await updateThreadDoc(id, input);
    },
    [isDemoMode, persistDemo]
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

  const addOrder = useCallback(
    async (input: NewOrderInput) => {
      if (!user) return;
      if (isDemoMode) {
        const totalPieces = Math.max(1, Math.round(input.totalPieces));
        const completedPieces = Math.min(totalPieces, Math.max(0, Math.round(input.completedPieces)));
        const newOrder: ProductionOrder = {
          id: `ord_${Date.now()}`,
          orderDate: input.orderDate,
          deliveryDate: input.deliveryDate,
          monthKey: getMonthKeyFromDate(input.orderDate),
          partyName: input.partyName.trim(),
          designName: input.designName.trim(),
          machineNo: input.machineNo.trim(),
          operatorName: input.operatorName.trim(),
          totalPieces,
          completedPieces,
          stitchesPerPiece: Math.max(0, Math.round(input.stitchesPerPiece)),
          ratePer1000Stitches: Math.max(0, Number(input.ratePer1000Stitches)),
          estimatedBill: Math.max(0, Math.round(input.estimatedBill)),
          status: input.status,
          billed: false,
          notes: input.notes.trim(),
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        };
        persistDemo((prev) => ({
          ...prev,
          orders: [newOrder, ...prev.orders].sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
        }));
        return;
      }
      await createOrderDoc(input, user.uid);
    },
    [user, isDemoMode, persistDemo]
  );

  const updateOrderProgress = useCallback(
    async (
      order: ProductionOrder,
      patch: Partial<
        Pick<ProductionOrder, 'completedPieces' | 'status' | 'billed' | 'machineNo' | 'operatorName' | 'notes'>
      >
    ) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          orders: prev.orders.map((item) =>
            item.id === order.id
              ? {
                  ...item,
                  completedPieces:
                    patch.completedPieces !== undefined
                      ? Math.min(item.totalPieces, Math.max(0, Math.round(patch.completedPieces)))
                      : item.completedPieces,
                  status: patch.status ?? item.status,
                  billed: patch.billed ?? item.billed,
                  machineNo: patch.machineNo !== undefined ? patch.machineNo.trim() : item.machineNo,
                  operatorName:
                    patch.operatorName !== undefined ? patch.operatorName.trim() : item.operatorName,
                  notes: patch.notes !== undefined ? patch.notes.trim() : item.notes,
                }
              : item
          ),
        }));
        return;
      }
      await updateOrderProgressDoc(order, patch);
    },
    [isDemoMode, persistDemo]
  );

  const convertOrderToBill = useCallback(
    async (order: ProductionOrder, paidAmount: number, paymentMethod: PaymentMethod) => {
      if (!user) return;
      const billDate = getTodayIso();
      await addIncome({
        date: billDate,
        partyName: order.partyName,
        workDesc: order.designName,
        pieces: order.totalPieces,
        stitchesPerPiece: order.stitchesPerPiece || undefined,
        ratePer1000Stitches: order.ratePer1000Stitches || undefined,
        totalBill: order.estimatedBill,
        paidAmount,
        paymentMethod,
      });
      await updateOrderProgress(order, {
        completedPieces: order.totalPieces,
        status: 'ডেলিভারি',
        billed: true,
      });
    },
    [user, addIncome, updateOrderProgress]
  );

  const deleteOrder = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        persistDemo((prev) => ({
          ...prev,
          orders: prev.orders.filter((o) => o.id !== id),
        }));
        return;
      }
      await deleteOrderDoc(id);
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
    applyDemoState(fresh);
  }, [applyDemoState]);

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
        orders,
        monthIncomes,
        monthExpenses,
        monthThreads,
        monthPayrollRows,
        monthOrders,
        knownParties,
        knownSuppliers,
        knownMachines,
        summary,
        addIncome,
        updateIncome,
        collectIncomeDue,
        deleteIncome,
        addExpense,
        updateExpense,
        deleteExpense,
        addThread,
        updateThread,
        paySupplierDue,
        deleteThread,
        addStaff,
        editStaff,
        deleteStaff,
        updatePayrollRecord,
        addOrder,
        updateOrderProgress,
        convertOrderToBill,
        deleteOrder,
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
