import { Check, Copy, Printer } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import type { PayrollRecord } from '../types';
import { buildPayslipText } from '../utils/calculations';
import { formatDateBD, formatMonthLabel, formatTaka } from '../utils/formatters';
import { Modal } from './Modal';

interface PayslipModalProps {
  record: PayrollRecord | null;
  factoryName: string;
  onClose: () => void;
}

export function PayslipModal({ record, factoryName, onClose }: PayslipModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  if (!record) return null;

  const monthLabel = formatMonthLabel(record.monthKey);
  const grossPay = record.baseSalary + record.overtimeAmount + record.bonusAmount;
  const isPaid = record.status === 'paid';

  const handleCopyPayslip = async () => {
    const text = buildPayslipText(factoryName, monthLabel, record, formatTaka);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('বেতন স্লিপ কপি হয়েছে — হোয়াটসঅ্যাপে পেস্ট করুন।');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('কপি করা যায়নি।', 'error');
    }
  };

  return (
    <Modal
      open={Boolean(record)}
      onClose={onClose}
      title="মাসিক বেতন স্লিপ"
      subtitle={`${record.staffName} · ${monthLabel}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Printable Payslip Card */}
        <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3.5">
            <div>
              <h3 className="text-base font-bold text-slate-900">{factoryName}</h3>
              <p className="text-xs text-slate-500 mt-0.5">মাসিক বেতন স্লিপ</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">বেতনের মাস</p>
              <p className="text-xs font-semibold text-slate-900">{monthLabel}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50/80 border border-slate-200/80 rounded-lg p-3.5">
            <div>
              <p className="text-slate-400">কর্মীর নাম</p>
              <p className="font-semibold text-slate-900 text-sm mt-0.5">{record.staffName}</p>
              <p className="text-slate-500 mt-0.5">{record.role}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-400">মেশিন / বিভাগ</p>
              <p className="font-medium text-slate-800 text-sm mt-0.5">
                {record.machineNo || record.group}
              </p>
              <p
                className={`font-medium mt-0.5 ${
                  isPaid ? 'text-emerald-700' : 'text-amber-600'
                }`}
              >
                {isPaid
                  ? `পরিশোধিত (${formatDateBD(record.paidDate)})`
                  : 'বেতন বাকি আছে'}
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">মূল বেতন</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatTaka(record.baseSalary)}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">ওভারটাইম</span>
              <span className="font-medium text-emerald-700 tabular-nums">
                +{formatTaka(record.overtimeAmount)}
              </span>
            </div>
            {record.bonusAmount > 0 && (
              <div className="py-2 flex items-center justify-between">
                <span className="text-slate-600">বোনাস</span>
                <span className="font-medium text-emerald-700 tabular-nums">
                  +{formatTaka(record.bonusAmount)}
                </span>
              </div>
            )}
            <div className="py-2 flex items-center justify-between text-slate-700 font-medium">
              <span>মোট প্রাপ্য</span>
              <span className="tabular-nums">{formatTaka(grossPay)}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">অগ্রিম কর্তন</span>
              <span className="font-medium text-amber-700 tabular-nums">
                -{formatTaka(record.advanceDeducted)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between font-bold text-base">
              <span className="text-slate-900">নিট প্রদেয়</span>
              <span className="text-teal-800 tabular-nums">{formatTaka(record.netPayable)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 pt-6 text-[11px] text-slate-400">
            <div className="border-t border-slate-200 pt-1.5 text-center">কর্মীর স্বাক্ষর</div>
            <div className="border-t border-slate-200 pt-1.5 text-center">কর্তৃপক্ষের স্বাক্ষর</div>
          </div>
        </div>

        {/* Actions */}
        <div className="no-print flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleCopyPayslip()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'কপি হয়েছে' : 'হোয়াটসঅ্যাপে কপি'}
          </button>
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
    </Modal>
  );
}
