import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import type { UserRole } from '../types';

export function SettingsPage() {
  const { user, isOwner, isDemoMode } = useAuth();
  const { factoryName, users, updateFactoryName, updateUserRole, resetDemoData } = useData();
  const { showToast } = useToast();

  const [nameInput, setNameInput] = useState(factoryName);
  const [savingName, setSavingName] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  if (!isOwner) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-xl p-8 text-center text-sm text-slate-500">
        সেটিংস শুধুমাত্র মালিকের জন্য সংরক্ষিত।
      </div>
    );
  }

  const handleSaveFactoryName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      showToast('কারখানার নাম লিখুন।', 'error');
      return;
    }
    setSavingName(true);
    try {
      await updateFactoryName(nameInput.trim());
      showToast('নাম আপডেট হয়েছে।');
    } catch {
      showToast('আপডেট ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSavingName(false);
    }
  };

  const handleRoleChange = async (uid: string, role: UserRole) => {
    setUpdatingUid(uid);
    try {
      await updateUserRole(uid, role);
      showToast('রোল পরিবর্তন হয়েছে।');
    } catch {
      showToast('রোল পরিবর্তন ব্যর্থ হয়েছে।', 'error');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleResetDemo = () => {
    resetDemoData();
    setResetConfirmOpen(false);
    showToast('ডেমো ডেটা রিসেট হয়েছে।');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Factory Name */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">কারখানার নাম</h2>
        <form onSubmit={handleSaveFactoryName} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="factory-name" className="sr-only">
            কারখানার নাম
          </label>
          <input
            id="factory-name"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={120}
            className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={savingName}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            {savingName ? 'সেভ হচ্ছে...' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </section>

      {/* User Roles */}
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80">
          <h2 className="text-sm font-semibold text-slate-900">ব্যবহারকারী ও রোল</h2>
        </div>

        <div className="divide-y divide-slate-100">
          {users.map((u) => {
            const isSelf = u.uid === user?.uid;
            return (
              <div
                key={u.uid}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {u.name} {isSelf && <span className="text-xs text-teal-700">(আপনি)</span>}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{u.email}</p>
                </div>

                <label htmlFor={`role-${u.uid}`} className="sr-only">
                  {u.name} এর রোল
                </label>
                <select
                  id={`role-${u.uid}`}
                  value={u.role}
                  disabled={isSelf || updatingUid === u.uid}
                  onChange={(e) => void handleRoleChange(u.uid, e.target.value as UserRole)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="owner">মালিক</option>
                  <option value="manager">ম্যানেজার</option>
                </select>
              </div>
            );
          })}
        </div>
      </section>

      {isDemoMode && (
        <div>
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 text-xs font-medium transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ডেমো ডেটা রিসেট করুন
          </button>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
        title="ডেমো ডেটা রিসেট করুন"
        description="সকল পরিবর্তন মুছে প্রাথমিক ডেটা পুনরায় লোড হবে।"
        confirmLabel="রিসেট করুন"
      />
    </div>
  );
}
