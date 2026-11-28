import { useCallback, useEffect, useState } from 'react';
import { AuthPage } from './components/AuthPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { OfflineIndicator, PWAInstallPrompt } from './components/PWAInstallPrompt';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardPage } from './pages/DashboardPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { IncomePage } from './pages/IncomePage';
import { OrdersPage } from './pages/OrdersPage';
import { PartiesPage } from './pages/PartiesPage';
import { PayrollPage } from './pages/PayrollPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ThreadsPage } from './pages/ThreadsPage';
import type { AppTab } from './types';

function AppShell() {
  const { user, loading, isOwner } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [autoOpenModalTab, setAutoOpenModalTab] = useState<AppTab | null>(null);

  useEffect(() => {
    if (!isOwner && activeTab === 'settings') {
      setActiveTab('dashboard');
    }
  }, [isOwner, activeTab]);

  const handleNavigate = useCallback((tab: AppTab, openNewModal = false) => {
    setActiveTab(tab);
    setAutoOpenModalTab(openNewModal ? tab : null);
  }, []);

  const clearAutoOpen = useCallback(() => {
    setAutoOpenModalTab(null);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-7 h-7 border-2 border-teal-700 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPage />
        <PWAInstallPrompt />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <DataProvider>
      <Layout activeTab={activeTab} onNavigate={handleNavigate}>
        {activeTab === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
        {activeTab === 'orders' && (
          <OrdersPage
            autoOpenNew={autoOpenModalTab === 'orders'}
            onAutoOpenHandled={clearAutoOpen}
          />
        )}
        {activeTab === 'incomes' && (
          <IncomePage
            autoOpenNew={autoOpenModalTab === 'incomes'}
            onAutoOpenHandled={clearAutoOpen}
          />
        )}
        {activeTab === 'expenses' && (
          <ExpensesPage
            autoOpenNew={autoOpenModalTab === 'expenses'}
            onAutoOpenHandled={clearAutoOpen}
          />
        )}
        {activeTab === 'threads' && (
          <ThreadsPage
            autoOpenNew={autoOpenModalTab === 'threads'}
            onAutoOpenHandled={clearAutoOpen}
          />
        )}
        {activeTab === 'parties' && <PartiesPage />}
        {activeTab === 'payroll' && <PayrollPage />}
        {activeTab === 'reports' && <ReportsPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </Layout>
      <PWAInstallPrompt />
      <OfflineIndicator />
    </DataProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
