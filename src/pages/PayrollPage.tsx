import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import { PayslipModal } from '../components/PayslipModal';
import { TableSkeleton } from '../components/SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import {
  STAFF_GROUPS,
  STAFF_SHIFTS,
  type PayrollRecord,
  type StaffGroup,
  type StaffMember,
  type StaffShift,
} from '../types';
import { formatDateBD, formatMonthLabel, formatTaka, getTodayIso } from '../utils/formatters';

type PayrollGroupFilter = 'all' | StaffGroup;

export function PayrollPage() {
  const { isOwner } = useAuth();
  const {
    loadingData,
    factoryName,
    selectedMonth,
    staff,
    monthPayrollRows,
    summary,
    addStaff,
    editStaff,
    deleteStaff,
    updatePayrollRecord,
  } = useData();
  const { showToast } = useToast();

  const [groupFilter, setGroupFilter] = useState<PayrollGroupFilter>('all');

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffGroup, setStaffGroup] = useState<StaffGroup>('অপারেটর');
  const [staffRole, setStaffRole] = useState('অপারেটর');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffMachine, setStaffMachine] = useState('');
  const [staffShift, setStaffShift] = useState<StaffShift>('দিন');
  const [staffBaseSalary, setStaffBaseSalary] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);

  const [adjustModal, setAdjustModal] = useState<{
    record: PayrollRecord;
    mode: 'overtime' | 'advance';
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustBonus, setAdjustBonus] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const [payingStaffId, setPayingStaffId] = useState<string | null>(null);
  const [payslipRecord, setPayslipRecord] = useState<PayrollRecord | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const staffById = useMemo(() => {
    const map = new Map<string, StaffMember>();
    for (const s of staff) map.set(s.id, s);
    return map;
  }, [staff]);

  const filteredRows = useMemo(() => {
    if (groupFilter === 'all') return monthPayrollRows;
    return monthPayrollRows.filter((row) => row.group === groupFilter);
  }, [monthPayrollRows, groupFilter]);

  const openNewStaffModal = () => {
    setEditingStaff(null);
    setStaffName('');
    setStaffGroup('অপারেটর');
    setStaffRole('অপারেটর');
    setStaffPhone('');
    setStaffMachine('');
    setStaffShift('দিন');
    setStaffBaseSalary('');
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (member: StaffMember) => {
    setEditingStaff(member);
    setStaffName(member.name);
    setStaffGroup(member.group);
    setStaffRole(member.role);
    setStaffPhone(member.phone);
    setStaffMachine(member.machineNo);
    setStaffShift(member.shift);
    setStaffBaseSalary(String(member.baseSalary));
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const salaryNum = Math.round(Number(staffBaseSalary) || 0);
    if (!staffName.trim() || !staffRole.trim() || salaryNum <= 0) {
      showToast('সঠিক নাম, পদবী ও মূল বেতন লিখুন।', 'error');
      return;
    }

    setStaffBusy(true);
    try {
      const payload = {
        name: staffName.trim(),
        group: staffGroup,
        role: staffRole.trim(),
        phone: staffPhone.trim(),
        machineNo: staffMachine.trim(),
        shift: staffShift,
        baseSalary: salaryNum,
        active: true,
      };
      if (editingStaff) {
        await editStaff(editingStaff.id, payload);
        showToast('প্রোফাইল আপডেট হয়েছে।');
      } else {
        await addStaff(payload);
        showToast(`${payload.name} যুক্ত হয়েছে।`);
      }
      setStaffModalOpen(false);
    } catch {
      showToast('সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setStaffBusy(false);
    }
  };

  const openAdjustModal = (record: PayrollRecord, mode: 'overtime' | 'advance') => {
    setAdjustModal({ record, mode });
    setAdjustAmount('');
    setAdjustBonus(mode === 'overtime' ? String(record.bonusAmount || '') : '');
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    const addVal = Math.max(0, Math.round(Number(adjustAmount) || 0));
    const bonusVal = Math.max(0, Math.round(Number(adjustBonus) || 0));

    if (adjustModal.mode === 'overtime' && addVal === 0 && bonusVal === adjustModal.record.bonusAmount) {
      showToast('ওভারটাইম বা বোনাস লিখুন।', 'error');
      return;
    }
    if (adjustModal.mode === 'advance' && addVal <= 0) {
      showToast('অগ্রিম টাকার পরিমাণ ০ এর বেশি হতে হবে।', 'error');
      return;
    }

    setAdjustBusy(true);
    try {
      if (adjustModal.mode === 'overtime') {
        await updatePayrollRecord(adjustModal.record, {
          overtimeAmount: adjustModal.record.overtimeAmount + addVal,
          bonusAmount: bonusVal,
        });
        showToast('ওভারটাইম আপডেট হয়েছে।');
      } else {
        await updatePayrollRecord(adjustModal.record, {
          advanceDeducted: adjustModal.record.advanceDeducted + addVal,
        });
        showToast(`${formatTaka(addVal)} অগ্রিম যুক্ত হয়েছে।`);
      }
      setAdjustModal(null);
    } catch {
      showToast('আপডেট ব্যর্থ হয়েছে।', 'error');
    } finally {
      setAdjustBusy(false);
    }
  };

  const handlePaySalary = async (record: PayrollRecord) => {
    setPayingStaffId(record.staffId);
    try {
      await updatePayrollRecord(record, {
        status: 'paid',
        paidDate: getTodayIso(),
      });
      showToast(`${record.staffName} এর বেতন পরিশোধ হয়েছে।`);
    } catch {
      showToast('বেতন পরিশোধ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setPayingStaffId(null);
    }
  };

  const handleDeleteStaff = async () => {
    if (!deletingStaff) return;
    setDeleteBusy(true);
    try {
      await deleteStaff(deletingStaff.id);
      setDeletingStaff(null);
      showToast('প্রোফাইল মুছে ফেলা হয়েছে।');
    } catch {
      showToast('মুছে ফেলতে সমস্যা হয়েছে।', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Summary Strip */}
      <div className="bg-white border border-slate-200/90 rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">মোট মাসিক বেতন বিল</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatTaka(summary.totalPayrollBill)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">পরিশোধিত (বেতন + অগ্রিম)</p>
          <p className="text-xl font-bold text-teal-700 mt-1 tabular-nums">
            {formatTaka(summary.totalSalaryAndAdvancePaid)}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="text-xs text-slate-500">বেতন বাকি আছে</p>
          <p className="text-xl font-bold text-amber-600 mt-1 tabular-nums">
            {formatTaka(summary.totalSalaryRemaining)}
          </p>
        </div>
      </div>

      {/* Table Section */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'সবাই' },
                { id: 'অপারেটর', label: 'মেশিন অপারেটর' },
                { id: 'কর্মচারী', label: 'সাধারণ কর্মচারী' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  groupFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={openNewStaffModal}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              নতুন স্টাফ
            </button>
          )}
        </div>

        {loadingData ? (
          <div className="p-4">
            <TableSkeleton rows={5} />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-400">
            কোনো অপারেটর বা কর্মচারী নেই
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium">নাম ও মেশিন</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">মূল বেতন</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">ওভারটাইম</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অগ্রিম</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">নিট প্রদেয়</th>
                  <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const member = staffById.get(row.staffId);
                  const isPaid = row.status === 'paid';

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 min-w-[200px]">
                        <p className="font-medium text-slate-900">{row.staffName}</p>
                        <p className="text-xs text-slate-400">
                          {row.role}
                          {row.machineNo ? ` · ${row.machineNo}` : ''}
                          {member?.shift ? ` · ${member.shift}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatTaka(row.baseSalary)}
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                        +{formatTaka(row.overtimeAmount + row.bonusAmount)}
                      </td>
                      <td className="py-3 px-4 text-right text-amber-700 tabular-nums whitespace-nowrap">
                        -{formatTaka(row.advanceDeducted)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{formatTaka(row.netPayable)}</p>
                        <p
                          className={`text-[11px] ${
                            isPaid ? 'text-emerald-700' : 'text-amber-600'
                          }`}
                        >
                          {isPaid ? `পরিশোধিত (${formatDateBD(row.paidDate)})` : 'বাকি'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!isPaid && (
                            <>
                              <button
                                type="button"
                                onClick={() => openAdjustModal(row, 'overtime')}
                                aria-label={`${row.staffName} ওভারটাইম যোগ`}
                                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                              >
                                + ওভারটাইম
                              </button>
                              <button
                                type="button"
                                onClick={() => openAdjustModal(row, 'advance')}
                                aria-label={`${row.staffName} অগ্রিম যোগ`}
                                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                              >
                                + অগ্রিম
                              </button>
                            </>
                          )}

                          {!isPaid && isOwner && (
                            <button
                              type="button"
                              disabled={payingStaffId === row.staffId}
                              onClick={() => void handlePaySalary(row)}
                              aria-label={`${row.staffName} বেতন পরিশোধ করুন`}
                              className="px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                            >
                              {payingStaffId === row.staffId ? '...' : 'বেতন পরিশোধ করুন'}
                            </button>
                          )}

                          {isPaid && (
                            <span className="text-xs font-medium text-emerald-700 px-1.5">
                              পরিশোধিত
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setPayslipRecord(row)}
                            aria-label={`${row.staffName} বেতন স্লিপ`}
                            title="বেতন স্লিপ ও প্রিন্ট"
                            className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 hover:bg-teal-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {isOwner && member && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditStaffModal(member)}
                                aria-label={`${member.name} প্রোফাইল এডিট`}
                                title="এডিট"
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingStaff(member)}
                                aria-label={`${member.name} মুছুন`}
                                title="মুছুন"
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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

      {/* Staff Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editingStaff ? 'স্টাফ প্রোফাইল আপডেট' : 'নতুন অপারেটর / কর্মচারী'}
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="stf-name" className="block text-xs font-medium text-slate-700 mb-1">
                নাম
              </label>
              <input
                id="stf-name"
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="stf-group" className="block text-xs font-medium text-slate-700 mb-1">
                বিভাগ
              </label>
              <select
                id="stf-group"
                value={staffGroup}
                onChange={(e) => setStaffGroup(e.target.value as StaffGroup)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {STAFF_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="stf-role" className="block text-xs font-medium text-slate-700 mb-1">
                পদবী
              </label>
              <input
                id="stf-role"
                type="text"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="stf-phone" className="block text-xs font-medium text-slate-700 mb-1">
                মোবাইল
              </label>
              <input
                id="stf-phone"
                type="text"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="stf-machine" className="block text-xs font-medium text-slate-700 mb-1">
                মেশিন নং
              </label>
              <input
                id="stf-machine"
                type="text"
                value={staffMachine}
                onChange={(e) => setStaffMachine(e.target.value)}
                placeholder="মেশিন #০১"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="stf-shift" className="block text-xs font-medium text-slate-700 mb-1">
                শিফট
              </label>
              <select
                id="stf-shift"
                value={staffShift}
                onChange={(e) => setStaffShift(e.target.value as StaffShift)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {STAFF_SHIFTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="stf-salary" className="block text-xs font-medium text-slate-700 mb-1">
                মূল বেতন (৳)
              </label>
              <input
                id="stf-salary"
                type="number"
                min={1}
                value={staffBaseSalary}
                onChange={(e) => setStaffBaseSalary(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={staffBusy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
            >
              {staffBusy ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Overtime / Advance Modal */}
      <Modal
        open={Boolean(adjustModal)}
        onClose={() => setAdjustModal(null)}
        title={adjustModal?.mode === 'overtime' ? 'ওভারটাইম ও বোনাস' : 'অগ্রিম প্রদান'}
        subtitle={
          adjustModal
            ? `${adjustModal.record.staffName} · ${formatMonthLabel(selectedMonth)}`
            : undefined
        }
      >
        {adjustModal && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div>
              <label htmlFor="adj-amount" className="block text-xs font-medium text-slate-700 mb-1">
                {adjustModal.mode === 'overtime'
                  ? 'নতুন ওভারটাইম যোগ (৳)'
                  : 'নতুন অগ্রিম প্রদান (৳)'}
              </label>
              <input
                id="adj-amount"
                type="number"
                min={0}
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder="1000"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {adjustModal.mode === 'overtime' && (
              <div>
                <label htmlFor="adj-bonus" className="block text-xs font-medium text-slate-700 mb-1">
                  মোট বোনাস (৳)
                </label>
                <input
                  id="adj-bonus"
                  type="number"
                  min={0}
                  value={adjustBonus}
                  onChange={(e) => setAdjustBonus(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={adjustBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
              >
                {adjustBusy ? 'সংরক্ষণ হচ্ছে...' : 'আপডেট করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <PayslipModal
        record={payslipRecord}
        factoryName={factoryName}
        onClose={() => setPayslipRecord(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingStaff)}
        onClose={() => setDeletingStaff(null)}
        onConfirm={handleDeleteStaff}
        loading={deleteBusy}
        title="প্রোফাইল মুছে ফেলুন"
        description={`"${deletingStaff?.name || ''}" এর প্রোফাইলটি মুছে ফেলতে চান?`}
      />
    </div>
  );
}
