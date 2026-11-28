import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import type {
  ExpenseEntry,
  IncomeEntry,
  OrderStatus,
  PaymentHistoryItem,
  PayrollRecord,
  ProductionOrder,
  StaffMember,
  ThreadPurchase,
  UserProfile,
  UserRole,
} from '../types';
import { calculateDue, calculatePayrollNetPayable } from '../utils/calculations';
import { getMonthKeyFromDate, getTodayIso } from '../utils/formatters';

function requireDb() {
  if (!db) {
    throw new Error('Firebase Firestore কনফিগার করা হয়নি।');
  }
  return db;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampString(val: string, maxLength: number): string {
  return val.trim().slice(0, maxLength);
}

/**
 * Ensures the signed-in user has a Firestore profile under users/{uid}.
 * First registered user atomically creates /meta/factory + users/{uid} with role 'owner'.
 * Subsequent users default to 'manager' (bootstrapped admin maraju923@gmail.com always gets 'owner').
 */
export async function ensureUserProfile(
  uid: string,
  name: string,
  email: string,
  emailVerified: boolean
): Promise<UserProfile> {
  const firestore = requireDb();
  const userRef = doc(firestore, 'users', uid);

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      return {
        uid,
        name: String(data.name || name || 'ব্যবহারকারী'),
        email: String(data.email || email),
        role: data.role === 'owner' ? 'owner' : 'manager',
        createdAt: toIsoString(data.createdAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  const safeName = clampString(name || email.split('@')[0] || 'ব্যবহারকারী', 100);
  const safeEmail = clampString(email || 'user@embroideryhisab.bd', 150);
  const isBootstrappedOwner =
    safeEmail.toLowerCase() === 'maraju923@gmail.com' && emailVerified;

  const metaRef = doc(firestore, 'meta', 'factory');
  let metaExists = false;
  try {
    const metaSnap = await getDoc(metaRef);
    metaExists = metaSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'meta/factory');
  }

  const assignedRole: UserRole = !metaExists || isBootstrappedOwner ? 'owner' : 'manager';

  try {
    if (!metaExists) {
      const batch = writeBatch(firestore);
      batch.set(metaRef, {
        ownerUid: uid,
        factoryName: 'এমব্রয়ডারি হিসাব',
        createdAt: serverTimestamp(),
      });
      batch.set(userRef, {
        uid,
        name: safeName,
        email: safeEmail,
        role: 'owner',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await setDoc(userRef, {
        uid,
        name: safeName,
        email: safeEmail,
        role: assignedRole,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }

  return {
    uid,
    name: safeName,
    email: safeEmail,
    role: assignedRole,
    createdAt: new Date().toISOString(),
  };
}

export function subscribeFactoryName(onChange: (name: string) => void): Unsubscribe {
  const firestore = requireDb();
  const ref = doc(firestore, 'meta', 'factory');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists() && typeof snap.data().factoryName === 'string') {
        onChange(snap.data().factoryName);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'meta/factory');
    }
  );
}

export async function updateFactoryNameDoc(factoryName: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'meta', 'factory');
  try {
    await updateDoc(ref, { factoryName: clampString(factoryName, 120) });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'meta/factory');
  }
}

export function subscribeUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'users'),
    (snap) => {
      const list: UserProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          name: String(data.name || ''),
          email: String(data.email || ''),
          role: data.role === 'owner' ? 'owner' : 'manager',
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export async function updateUserRoleDoc(uid: string, role: UserRole): Promise<void> {
  const firestore = requireDb();
  try {
    await updateDoc(doc(firestore, 'users', uid), { role });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// === Incomes ===

export function subscribeIncomes(onData: (items: IncomeEntry[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'incomes'),
    (snap) => {
      const list: IncomeEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            date: String(data.date || ''),
            monthKey: String(data.monthKey || ''),
            partyName: String(data.partyName || ''),
            workDesc: String(data.workDesc || ''),
            pieces: typeof data.pieces === 'number' ? data.pieces : undefined,
            stitchesPerPiece:
              typeof data.stitchesPerPiece === 'number' ? data.stitchesPerPiece : undefined,
            ratePer1000Stitches:
              typeof data.ratePer1000Stitches === 'number' ? data.ratePer1000Stitches : undefined,
            totalBill: Number(data.totalBill || 0),
            paidAmount: Number(data.paidAmount || 0),
            dueAmount: Number(data.dueAmount || 0),
            paymentMethod: data.paymentMethod || 'নগদ',
            paymentHistory: Array.isArray(data.paymentHistory) ? data.paymentHistory : [],
            createdBy: String(data.createdBy || ''),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'incomes');
    }
  );
}

export type NewIncomeInput = Omit<IncomeEntry, 'id' | 'monthKey' | 'dueAmount' | 'paymentHistory' | 'createdBy' | 'createdAt'>;

export async function createIncomeDoc(input: NewIncomeInput, createdBy: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'incomes'));
  const totalBill = Math.max(0, Math.round(input.totalBill));
  const paidAmount = Math.min(totalBill, Math.max(0, Math.round(input.paidAmount)));
  const dueAmount = calculateDue(totalBill, paidAmount);
  const paymentHistory: PaymentHistoryItem[] =
    paidAmount > 0 ? [{ date: input.date, amount: paidAmount, method: input.paymentMethod }] : [];

  const payload: Record<string, unknown> = {
    date: input.date,
    monthKey: getMonthKeyFromDate(input.date),
    partyName: clampString(input.partyName, 120),
    workDesc: clampString(input.workDesc, 200),
    totalBill,
    paidAmount,
    dueAmount,
    paymentMethod: input.paymentMethod,
    paymentHistory,
    createdBy,
    createdAt: serverTimestamp(),
  };

  if (typeof input.pieces === 'number' && input.pieces > 0) payload.pieces = input.pieces;
  if (typeof input.stitchesPerPiece === 'number' && input.stitchesPerPiece > 0) {
    payload.stitchesPerPiece = input.stitchesPerPiece;
  }
  if (typeof input.ratePer1000Stitches === 'number' && input.ratePer1000Stitches > 0) {
    payload.ratePer1000Stitches = input.ratePer1000Stitches;
  }

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `incomes/${ref.id}`);
  }
}

export async function collectIncomeDueDoc(
  entry: IncomeEntry,
  payment: PaymentHistoryItem
): Promise<void> {
  const firestore = requireDb();
  const addAmount = Math.max(0, Math.round(payment.amount));
  const newPaid = Math.min(entry.totalBill, entry.paidAmount + addAmount);
  const newDue = calculateDue(entry.totalBill, newPaid);
  const updatedHistory = [...entry.paymentHistory, { ...payment, amount: addAmount }].slice(-50);

  try {
    await updateDoc(doc(firestore, 'incomes', entry.id), {
      paidAmount: newPaid,
      dueAmount: newDue,
      paymentHistory: updatedHistory,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incomes/${entry.id}`);
  }
}

export async function updateIncomeDoc(
  entry: IncomeEntry,
  input: NewIncomeInput
): Promise<void> {
  const firestore = requireDb();
  const totalBill = Math.max(0, Math.round(input.totalBill));
  const paidAmount = Math.min(totalBill, Math.max(0, Math.round(input.paidAmount)));
  const dueAmount = calculateDue(totalBill, paidAmount);

  const payload: Record<string, unknown> = {
    date: input.date,
    monthKey: getMonthKeyFromDate(input.date),
    partyName: clampString(input.partyName, 120),
    workDesc: clampString(input.workDesc, 200),
    totalBill,
    paidAmount,
    dueAmount,
    paymentMethod: input.paymentMethod,
  };

  if (typeof input.pieces === 'number' && input.pieces > 0) payload.pieces = input.pieces;
  if (typeof input.stitchesPerPiece === 'number' && input.stitchesPerPiece > 0) {
    payload.stitchesPerPiece = input.stitchesPerPiece;
  }
  if (typeof input.ratePer1000Stitches === 'number' && input.ratePer1000Stitches > 0) {
    payload.ratePer1000Stitches = input.ratePer1000Stitches;
  }

  try {
    await updateDoc(doc(firestore, 'incomes', entry.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incomes/${entry.id}`);
  }
}

export async function deleteIncomeDoc(id: string): Promise<void> {
  const firestore = requireDb();
  try {
    await deleteDoc(doc(firestore, 'incomes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `incomes/${id}`);
  }
}

// === Expenses ===

export function subscribeExpenses(onData: (items: ExpenseEntry[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'expenses'),
    (snap) => {
      const list: ExpenseEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            date: String(data.date || ''),
            monthKey: String(data.monthKey || ''),
            category: data.category || 'গাড়ি ভাড়া',
            description: String(data.description || ''),
            amount: Number(data.amount || 0),
            paymentMethod: data.paymentMethod || 'নগদ',
            createdBy: String(data.createdBy || ''),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'expenses');
    }
  );
}

export type NewExpenseInput = Omit<ExpenseEntry, 'id' | 'monthKey' | 'createdBy' | 'createdAt'>;

export async function createExpenseDoc(input: NewExpenseInput, createdBy: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'expenses'));
  try {
    await setDoc(ref, {
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      category: input.category,
      description: clampString(input.description, 240),
      amount: Math.max(1, Math.round(input.amount)),
      paymentMethod: input.paymentMethod,
      createdBy,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${ref.id}`);
  }
}

export async function updateExpenseDoc(id: string, input: NewExpenseInput): Promise<void> {
  const firestore = requireDb();
  try {
    await updateDoc(doc(firestore, 'expenses', id), {
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      category: input.category,
      description: clampString(input.description, 240),
      amount: Math.max(1, Math.round(input.amount)),
      paymentMethod: input.paymentMethod,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${id}`);
  }
}

export async function deleteExpenseDoc(id: string): Promise<void> {
  const firestore = requireDb();
  try {
    await deleteDoc(doc(firestore, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
  }
}

// === Threads ===

export function subscribeThreads(onData: (items: ThreadPurchase[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'threads'),
    (snap) => {
      const list: ThreadPurchase[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            date: String(data.date || ''),
            monthKey: String(data.monthKey || ''),
            supplierName: String(data.supplierName || ''),
            threadType: String(data.threadType || ''),
            colorCode: String(data.colorCode || ''),
            unit: data.unit || 'কোন',
            quantity: Number(data.quantity || 0),
            unitRate: Number(data.unitRate || 0),
            totalCost: Number(data.totalCost || 0),
            paidAmount: Number(data.paidAmount || 0),
            dueAmount: Number(data.dueAmount || 0),
            createdBy: String(data.createdBy || ''),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'threads');
    }
  );
}

export type NewThreadInput = Omit<ThreadPurchase, 'id' | 'monthKey' | 'dueAmount' | 'createdBy' | 'createdAt'>;

export async function createThreadDoc(input: NewThreadInput, createdBy: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'threads'));
  const totalCost = Math.max(0, Math.round(input.totalCost));
  const paidAmount = Math.min(totalCost, Math.max(0, Math.round(input.paidAmount)));
  const dueAmount = calculateDue(totalCost, paidAmount);

  try {
    await setDoc(ref, {
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      supplierName: clampString(input.supplierName, 120),
      threadType: clampString(input.threadType, 80),
      colorCode: clampString(input.colorCode, 60),
      unit: input.unit,
      quantity: Math.max(0.01, Number(input.quantity)),
      unitRate: Math.max(0, Number(input.unitRate)),
      totalCost,
      paidAmount,
      dueAmount,
      createdBy,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `threads/${ref.id}`);
  }
}

export async function paySupplierDueDoc(entry: ThreadPurchase, payAmount: number): Promise<void> {
  const firestore = requireDb();
  const addAmount = Math.max(0, Math.round(payAmount));
  const newPaid = Math.min(entry.totalCost, entry.paidAmount + addAmount);
  const newDue = calculateDue(entry.totalCost, newPaid);

  try {
    await updateDoc(doc(firestore, 'threads', entry.id), {
      paidAmount: newPaid,
      dueAmount: newDue,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `threads/${entry.id}`);
  }
}

export async function updateThreadDoc(id: string, input: NewThreadInput): Promise<void> {
  const firestore = requireDb();
  const totalCost = Math.max(0, Math.round(input.totalCost));
  const paidAmount = Math.min(totalCost, Math.max(0, Math.round(input.paidAmount)));
  const dueAmount = calculateDue(totalCost, paidAmount);

  try {
    await updateDoc(doc(firestore, 'threads', id), {
      date: input.date,
      monthKey: getMonthKeyFromDate(input.date),
      supplierName: clampString(input.supplierName, 120),
      threadType: clampString(input.threadType, 80),
      colorCode: clampString(input.colorCode, 60),
      unit: input.unit,
      quantity: Math.max(0.01, Number(input.quantity)),
      unitRate: Math.max(0, Number(input.unitRate)),
      totalCost,
      paidAmount,
      dueAmount,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `threads/${id}`);
  }
}

export async function deleteThreadDoc(id: string): Promise<void> {
  const firestore = requireDb();
  try {
    await deleteDoc(doc(firestore, 'threads', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `threads/${id}`);
  }
}

// === Staff ===

export function subscribeStaff(onData: (items: StaffMember[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'staff'),
    (snap) => {
      const list: StaffMember[] = snap.docs
        .map((d): StaffMember => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            group: data.group === 'কর্মচারী' ? 'কর্মচারী' : 'অপারেটর',
            role: String(data.role || ''),
            phone: String(data.phone || ''),
            machineNo: String(data.machineNo || ''),
            shift: data.shift || 'দিন',
            baseSalary: Number(data.baseSalary || 0),
            active: Boolean(data.active),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'staff');
    }
  );
}

export type StaffInput = Omit<StaffMember, 'id' | 'createdAt'>;

export async function createStaffDoc(input: StaffInput): Promise<void> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'staff'));
  try {
    await setDoc(ref, {
      name: clampString(input.name, 120),
      group: input.group,
      role: clampString(input.role, 80),
      phone: clampString(input.phone, 30),
      machineNo: clampString(input.machineNo, 40),
      shift: input.shift,
      baseSalary: Math.max(0, Math.round(input.baseSalary)),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `staff/${ref.id}`);
  }
}

export async function updateStaffDoc(id: string, input: StaffInput): Promise<void> {
  const firestore = requireDb();
  try {
    await updateDoc(doc(firestore, 'staff', id), {
      name: clampString(input.name, 120),
      group: input.group,
      role: clampString(input.role, 80),
      phone: clampString(input.phone, 30),
      machineNo: clampString(input.machineNo, 40),
      shift: input.shift,
      baseSalary: Math.max(0, Math.round(input.baseSalary)),
      active: Boolean(input.active),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff/${id}`);
  }
}

export async function deleteStaffDoc(id: string): Promise<void> {
  const firestore = requireDb();
  try {
    await deleteDoc(doc(firestore, 'staff', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff/${id}`);
  }
}

// === Payroll ===

export function subscribePayroll(onData: (items: PayrollRecord[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'payroll'),
    (snap) => {
      const list: PayrollRecord[] = snap.docs.map((d): PayrollRecord => {
        const data = d.data();
        return {
          id: d.id,
          monthKey: String(data.monthKey || ''),
          staffId: String(data.staffId || ''),
          staffName: String(data.staffName || ''),
          group: data.group === 'কর্মচারী' ? 'কর্মচারী' : 'অপারেটর',
          role: String(data.role || ''),
          machineNo: String(data.machineNo || ''),
          baseSalary: Number(data.baseSalary || 0),
          overtimeAmount: Number(data.overtimeAmount || 0),
          bonusAmount: Number(data.bonusAmount || 0),
          advanceDeducted: Number(data.advanceDeducted || 0),
          netPayable: Number(data.netPayable || 0),
          status: data.status === 'paid' ? 'paid' : 'unpaid',
          paidDate: String(data.paidDate || ''),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'payroll');
    }
  );
}

export async function upsertPayrollDoc(
  record: PayrollRecord,
  patch: Partial<Pick<PayrollRecord, 'overtimeAmount' | 'bonusAmount' | 'advanceDeducted' | 'status' | 'paidDate'>>
): Promise<void> {
  const firestore = requireDb();
  const docId = `${record.monthKey}_${record.staffId}`;
  const ref = doc(firestore, 'payroll', docId);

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

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        monthKey: record.monthKey,
        staffId: record.staffId,
        staffName: clampString(record.staffName, 120),
        group: record.group,
        role: clampString(record.role, 80),
        machineNo: clampString(record.machineNo, 40),
        baseSalary: Math.max(0, Math.round(record.baseSalary)),
        overtimeAmount,
        bonusAmount,
        advanceDeducted,
        netPayable,
        status,
        paidDate,
        updatedAt: serverTimestamp(),
      });
    } else if (status === 'unpaid' && snap.data().status === 'unpaid') {
      await updateDoc(ref, {
        overtimeAmount,
        bonusAmount,
        advanceDeducted,
        netPayable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        staffName: clampString(record.staffName, 120),
        group: record.group,
        role: clampString(record.role, 80),
        machineNo: clampString(record.machineNo, 40),
        baseSalary: Math.max(0, Math.round(record.baseSalary)),
        overtimeAmount,
        bonusAmount,
        advanceDeducted,
        netPayable,
        status,
        paidDate,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payroll/${docId}`);
  }
}

// === Production Orders ===

export function subscribeOrders(onData: (items: ProductionOrder[]) => void): Unsubscribe {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'orders'),
    (snap) => {
      const list: ProductionOrder[] = snap.docs
        .map((d): ProductionOrder => {
          const data = d.data();
          const rawStatus = String(data.status || 'অপেক্ষমান');
          const status: OrderStatus =
            rawStatus === 'চলমান' ||
            rawStatus === 'সম্পন্ন' ||
            rawStatus === 'ডেলিভারি'
              ? rawStatus
              : 'অপেক্ষমান';
          return {
            id: d.id,
            orderDate: String(data.orderDate || ''),
            deliveryDate: String(data.deliveryDate || ''),
            monthKey: String(data.monthKey || ''),
            partyName: String(data.partyName || ''),
            designName: String(data.designName || ''),
            machineNo: String(data.machineNo || ''),
            operatorName: String(data.operatorName || ''),
            totalPieces: Number(data.totalPieces || 0),
            completedPieces: Number(data.completedPieces || 0),
            stitchesPerPiece: Number(data.stitchesPerPiece || 0),
            ratePer1000Stitches: Number(data.ratePer1000Stitches || 0),
            estimatedBill: Number(data.estimatedBill || 0),
            status,
            billed: Boolean(data.billed),
            notes: String(data.notes || ''),
            createdBy: String(data.createdBy || ''),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    }
  );
}

export type NewOrderInput = Omit<
  ProductionOrder,
  'id' | 'monthKey' | 'billed' | 'createdBy' | 'createdAt'
>;

export async function createOrderDoc(input: NewOrderInput, createdBy: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'orders'));
  const totalPieces = Math.max(1, Math.round(input.totalPieces));
  const completedPieces = Math.min(totalPieces, Math.max(0, Math.round(input.completedPieces)));

  try {
    await setDoc(ref, {
      orderDate: input.orderDate,
      deliveryDate: input.deliveryDate,
      monthKey: getMonthKeyFromDate(input.orderDate),
      partyName: clampString(input.partyName, 120),
      designName: clampString(input.designName, 200),
      machineNo: clampString(input.machineNo, 40),
      operatorName: clampString(input.operatorName, 100),
      totalPieces,
      completedPieces,
      stitchesPerPiece: Math.max(0, Math.round(input.stitchesPerPiece)),
      ratePer1000Stitches: Math.max(0, Number(input.ratePer1000Stitches)),
      estimatedBill: Math.max(0, Math.round(input.estimatedBill)),
      status: input.status,
      billed: false,
      notes: clampString(input.notes, 300),
      createdBy,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${ref.id}`);
  }
}

export async function updateOrderProgressDoc(
  order: ProductionOrder,
  patch: Partial<Pick<ProductionOrder, 'completedPieces' | 'status' | 'billed' | 'machineNo' | 'operatorName' | 'notes'>>
): Promise<void> {
  const firestore = requireDb();
  const payload: Record<string, unknown> = {};
  if (patch.completedPieces !== undefined) {
    payload.completedPieces = Math.min(order.totalPieces, Math.max(0, Math.round(patch.completedPieces)));
  }
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.billed !== undefined) payload.billed = patch.billed;
  if (patch.machineNo !== undefined) payload.machineNo = clampString(patch.machineNo, 40);
  if (patch.operatorName !== undefined) payload.operatorName = clampString(patch.operatorName, 100);
  if (patch.notes !== undefined) payload.notes = clampString(patch.notes, 300);

  try {
    await updateDoc(doc(firestore, 'orders', order.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function deleteOrderDoc(id: string): Promise<void> {
  const firestore = requireDb();
  try {
    await deleteDoc(doc(firestore, 'orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${id}`);
  }
}
