import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
  Plus,
  Receipt,
  Search,
  Spool,
  Users,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { AppTab } from '../types';
import { formatDateBD, formatTaka } from '../utils/formatters';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: AppTab, openNewModal?: boolean) => void;
}

interface SearchHit {
  id: string;
  tab: AppTab;
  title: string;
  subtitle: string;
  amountLabel?: string;
  badge: string;
}

export function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const { orders, incomes, expenses, threads, staff } = useData();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: SearchHit[] = [];

    for (const item of orders) {
      if (
        item.partyName.toLowerCase().includes(q) ||
        item.designName.toLowerCase().includes(q) ||
        item.machineNo.toLowerCase().includes(q) ||
        item.operatorName.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `ord_${item.id}`,
          tab: 'orders',
          title: `${item.partyName} — ${item.designName}`,
          subtitle: `${item.machineNo} · ${item.status} · ${item.completedPieces}/${item.totalPieces} পিস`,
          amountLabel: formatTaka(item.estimatedBill),
          badge: 'মেশিন অর্ডার',
        });
      }
    }

    for (const item of incomes) {
      if (
        item.partyName.toLowerCase().includes(q) ||
        item.workDesc.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `inc_${item.id}`,
          tab: 'incomes',
          title: item.partyName,
          subtitle: `${item.workDesc} · ${formatDateBD(item.date)}`,
          amountLabel: formatTaka(item.totalBill),
          badge: 'আয় ও বিল',
        });
      }
    }

    for (const item of expenses) {
      if (
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `exp_${item.id}`,
          tab: 'expenses',
          title: item.description,
          subtitle: `${item.category} · ${formatDateBD(item.date)}`,
          amountLabel: formatTaka(item.amount),
          badge: 'দৈনিক খরচ',
        });
      }
    }

    for (const item of threads) {
      if (
        item.supplierName.toLowerCase().includes(q) ||
        item.threadType.toLowerCase().includes(q) ||
        item.colorCode.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `thr_${item.id}`,
          tab: 'threads',
          title: item.supplierName,
          subtitle: `${item.threadType}${item.colorCode ? ` (${item.colorCode})` : ''} · ${formatDateBD(item.date)}`,
          amountLabel: formatTaka(item.totalCost),
          badge: 'সুতো ক্রয়',
        });
      }
    }

    for (const member of staff) {
      if (
        member.name.toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q) ||
        member.machineNo.toLowerCase().includes(q) ||
        member.phone.includes(q)
      ) {
        hits.push({
          id: `stf_${member.id}`,
          tab: 'payroll',
          title: member.name,
          subtitle: `${member.role}${member.machineNo ? ` · ${member.machineNo}` : ''}`,
          amountLabel: formatTaka(member.baseSalary),
          badge: 'স্টাফ',
        });
      }
    }

    return hits.slice(0, 12);
  }, [query, orders, incomes, expenses, threads, staff]);

  if (!open) return null;

  const quickActions: Array<{
    label: string;
    tab: AppTab;
    openNew?: boolean;
    icon: typeof Plus;
  }> = [
    { label: 'নতুন মেশিন অর্ডার যোগ করুন', tab: 'orders', openNew: true, icon: ClipboardList },
    { label: 'নতুন পার্টি বিল যোগ করুন', tab: 'incomes', openNew: true, icon: Banknote },
    { label: 'নতুন গাড়ি ভাড়া / দৈনিক খরচ', tab: 'expenses', openNew: true, icon: Receipt },
    { label: 'নতুন সুতো ও কাঁচামাল ক্রয়', tab: 'threads', openNew: true, icon: Spool },
    { label: 'পার্টি ও সাপ্লায়ার খাতা', tab: 'parties', icon: BookOpen },
    { label: 'অপারেটর ও কর্মচারী বেতন শিট', tab: 'payroll', icon: Users },
    { label: 'মাসিক রিপোর্ট ও প্রিন্ট', tab: 'reports', icon: FileSpreadsheet },
  ];

  const handleSelect = (tab: AppTab, openNew = false) => {
    onNavigate(tab, openNew);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="দ্রুত অনুসন্ধান"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200/80">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="পার্টি, খরচ, সুতো সাপ্লায়ার বা অপারেটর খুঁজুন..."
            aria-label="সব তথ্য অনুসন্ধান করুন"
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {query.trim() === '' ? (
            <div className="space-y-0.5">
              <p className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                দ্রুত অ্যাকশন
              </p>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => handleSelect(act.tab, act.openNew)}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 transition-colors text-left"
                  >
                    <Icon className="w-4 h-4 text-teal-700 shrink-0" />
                    <span className="flex-1 truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              "{query}" এর জন্য কোনো ফলাফল পাওয়া যায়নি
            </p>
          ) : (
            <div className="space-y-0.5">
              <p className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                ফলাফল ({results.length})
              </p>
              {results.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => handleSelect(hit.tab)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-100/80 transition-colors text-left"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{hit.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {hit.badge} · {hit.subtitle}
                    </p>
                  </div>
                  {hit.amountLabel && (
                    <span className="text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                      {hit.amountLabel}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
