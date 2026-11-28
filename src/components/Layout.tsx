import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Scissors,
  Settings,
  Spool,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import type { AppTab } from '../types';
import { getMonthOptions } from '../utils/formatters';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'incomes', label: 'আয় ও বিল', icon: Banknote },
  { id: 'expenses', label: 'দৈনিক খরচ', icon: Receipt },
  { id: 'threads', label: 'সুতো ক্রয়', icon: Spool },
  { id: 'payroll', label: 'বেতন শিট', icon: Users },
  { id: 'reports', label: 'রিপোর্ট', icon: FileSpreadsheet },
  { id: 'settings', label: 'সেটিংস', icon: Settings, ownerOnly: true },
];

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  const { user, isOwner, isDemoMode, switchDemoRole, logout } = useAuth();
  const { selectedMonth, setSelectedMonth, factoryName } = useData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const monthOptions = useMemo(() => getMonthOptions(selectedMonth), [selectedMonth]);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !item.ownerOnly || isOwner),
    [isOwner]
  );

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'ড্যাশবোর্ড';

  const handleNavClick = (tab: AppTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80">
      {/* Minimal Brand */}
      <div className="h-14 px-5 border-b border-slate-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Scissors className="w-3.5 h-3.5" />
          </div>
          <span className="text-[15px] font-bold text-slate-900 truncate">
            {factoryName || 'এমব্রয়ডারি হিসাব'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="মেনু বন্ধ করুন"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="প্রধান নেভিগেশন">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-teal-50/90 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Minimal User Footer */}
      <div className="p-3.5 border-t border-slate-200/80 space-y-2.5">
        {isDemoMode && (
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => switchDemoRole('owner')}
              className={`py-1 text-xs font-medium rounded-md transition-colors ${
                isOwner ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              মালিক
            </button>
            <button
              type="button"
              onClick={() => {
                switchDemoRole('manager');
                if (activeTab === 'settings') onSelectTab('dashboard');
              }}
              className={`py-1 text-xs font-medium rounded-md transition-colors ${
                !isOwner ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              ম্যানেজার
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{user?.name}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {isOwner ? 'মালিক' : 'ম্যানেজার'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="লগআউট করুন"
            title="লগআউট"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50/80 flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:block lg:w-58 lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="নেভিগেশন মেনু"
        >
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] h-full z-50">{sidebarContent}</div>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-58">
        <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-7 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold text-slate-900 truncate">
              {currentNavLabel}
            </h1>
          </div>

          <div className="flex items-center shrink-0">
            <label htmlFor="global-month-selector" className="sr-only">
              মাস নির্বাচন করুন
            </label>
            <div className="relative flex items-center">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                id="global-month-selector"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="মাস নির্বাচন করুন"
                className="pl-8 pr-7 py-1.5 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-7 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
