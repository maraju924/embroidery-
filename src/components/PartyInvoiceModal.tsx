import { Check, Copy, Printer } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import type { IncomeEntry } from '../types';
import { buildPartyInvoiceText } from '../utils/calculations';
import { formatDateBD, formatIndianNumber, formatTaka } from '../utils/formatters';
import { Modal } from './Modal';

interface PartyInvoiceModalProps {
  entry: IncomeEntry | null;
  factoryName: string;
  onClose: () => void;
}

export function PartyInvoiceModal({ entry, factoryName, onClose }: PartyInvoiceModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  if (!entry) return null;

  const formattedDate = formatDateBD(entry.date);

  const handleCopySummary = async () => {
    const text = buildPartyInvoiceText(factoryName, entry, formattedDate, formatTaka);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('রসিদের সারাংশ কপি হয়েছে — হোয়াটসঅ্যাপে পেস্ট করুন।');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('কপি করা যায়নি।', 'error');
    }
  };

  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title="পার্টি বিল রসিদ"
      subtitle={`${entry.partyName} · ${formattedDate}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Printable Invoice Card */}
        <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3.5">
            <div>
              <h3 className="text-base font-bold text-slate-900">{factoryName}</h3>
              <p className="text-xs text-slate-500 mt-0.5">পার্টি বিল ও মানি রসিদ</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">তারিখ</p>
              <p className="text-xs font-semibold text-slate-900 tabular-nums">{formattedDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-slate-400">পার্টির নাম</p>
              <p className="font-semibold text-slate-900 text-sm mt-0.5">{entry.partyName}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-400">পেমেন্ট মাধ্যম</p>
              <p className="font-medium text-slate-800 text-sm mt-0.5">{entry.paymentMethod}</p>
            </div>
          </div>

          <div className="bg-slate-50/80 border border-slate-200/80 rounded-lg p-3.5 space-y-1.5">
            <p className="text-xs text-slate-500">কাজের বিবরণ</p>
            <p className="text-sm font-medium text-slate-900">{entry.workDesc}</p>
            {entry.pieces && entry.stitchesPerPiece && entry.ratePer1000Stitches ? (
              <p className="text-xs text-slate-500 tabular-nums pt-1">
                {formatIndianNumber(entry.pieces)} পিস × {formatIndianNumber(entry.stitchesPerPiece)} স্টিচ @{' '}
                {formatTaka(entry.ratePer1000Stitches)} / ১,০০০ স্টিচ
              </p>
            ) : null}
          </div>

          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">মোট বিল</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatTaka(entry.totalBill)}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">নগদ জমা</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {formatTaka(entry.paidAmount)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between font-bold">
              <span className="text-slate-900">বকেয়া</span>
              <span
                className={`tabular-nums ${
                  entry.dueAmount > 0 ? 'text-amber-600' : 'text-emerald-700'
                }`}
              >
                {entry.dueAmount > 0 ? formatTaka(entry.dueAmount) : 'পরিশোধিত'}
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="no-print flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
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
