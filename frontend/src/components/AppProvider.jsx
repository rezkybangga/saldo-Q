'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, notifyAlert, registerAlertHandler } from '@/lib/api';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [companySettings, setCompanySettings] = useState({
    company_name: 'CV Telaga Arta Baraka',
    tagline: 'Solusi Bisnis, Stone Crusher, Akuntansi & Armada',
    address: '',
    phone: '',
    email: '',
    website: '',
    npwp: '',
    bank_name: 'Bank BCA',
    bank_account: '',
    bank_holder: '',
    city: 'Jakarta',
    leader_name: 'Administrator',
    leader_title: 'Direktur',
  });
  const [alerts, setAlerts] = useState([]);
  const [monitoredUser, setMonitoredUser] = useState(null);
  const [quickTxModalOpen, setQuickTxModalOpen] = useState(false);
  const [quickTxDefaultType, setQuickTxDefaultType] = useState('INCOME');
  const [txRefreshCounter, setTxRefreshCounter] = useState(0);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);

  useEffect(() => {
    return registerAlertHandler((alert) => {
      setAlerts((prev) => [...prev.slice(-3), alert]);
      setTimeout(() => {
        setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      }, 4500);
    });
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const s = await apiFetch('/api/settings', { notifyError: false });
      if (s) setCompanySettings(s);
    } catch {
      // ignore
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await apiFetch('/api/auth/me', { notifyError: false });
      setUser(me);
      await loadSettings();
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthChecked(true);
    }
  }, [loadSettings]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authStatus = params.get('auth');
    const authError = params.get('auth_error');
    if (authError) {
      notifyAlert('error', authError, 'Login Google Gagal');
      window.history.replaceState({}, '', window.location.pathname);
    }

    refreshAuth().then((me) => {
      if (me && authStatus === 'google_success') {
        notifyAlert('success', `Selamat datang, ${me.full_name || me.username}!`, 'Login Google Berhasil');
        window.history.replaceState({}, '', window.location.pathname);
      }
    });
  }, [refreshAuth]);

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        notifySuccess: true,
        successTitle: 'Logout Berhasil',
      });
    } finally {
      setUser(null);
      setMonitoredUser(null);
    }
  };

  const effectiveUser = monitoredUser || user;

  const isAdmin = user?.role === 'administrator' || user?.role === 'admin';

  const refreshPendingUsers = useCallback(async () => {
    if (!isAdmin) {
      setPendingUsersCount(0);
      return;
    }
    try {
      const list = await apiFetch('/api/users', { notifyError: false });
      if (Array.isArray(list)) {
        setPendingUsersCount(list.filter((u) => String(u.status || '').toUpperCase() === 'PENDING').length);
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      setPendingUsersCount(0);
      return;
    }
    refreshPendingUsers();
    const timer = setInterval(refreshPendingUsers, 30000);
    return () => clearInterval(timer);
  }, [isAdmin, refreshPendingUsers]);

  const canAccess = useCallback(
    (menuId) => {
      if (!effectiveUser) return false;
      if (effectiveUser.role === 'administrator' || effectiveUser.role === 'admin') {
        return true;
      }
      if (menuId === 'users') return false;
      return Array.isArray(effectiveUser.allowed_menus) && effectiveUser.allowed_menus.includes(menuId);
    },
    [effectiveUser]
  );

  const openQuickTx = (type = 'INCOME') => {
    setQuickTxDefaultType(type);
    setQuickTxModalOpen(true);
  };

  const triggerTxRefresh = () => setTxRefreshCounter((c) => c + 1);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        authChecked,
        refreshAuth,
        companySettings,
        setCompanySettings,
        loadSettings,
        logout,
        isAdmin,
        canAccess,
        monitoredUser,
        setMonitoredUser,
        effectiveUser,
        quickTxModalOpen,
        setQuickTxModalOpen,
        quickTxDefaultType,
        openQuickTx,
        txRefreshCounter,
        triggerTxRefresh,
        pendingUsersCount,
        refreshPendingUsers,
      }}
    >
      {children}

      {/* Global Toast Stack */}
      <div className="no-print fixed right-4 top-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 pointer-events-none">
        {alerts.map((a) => (
          <div
            key={a.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-xl backdrop-blur-md transition-all',
              a.type === 'success' &&
                'border-emerald-500/40 bg-emerald-50/95 text-emerald-950 dark:bg-emerald-950/95 dark:text-emerald-100',
              a.type === 'error' &&
                'border-red-500/40 bg-red-50/95 text-red-950 dark:bg-red-950/95 dark:text-red-100',
              a.type === 'info' &&
                'border-sky-500/40 bg-sky-50/95 text-sky-950 dark:bg-sky-950/95 dark:text-sky-100'
            )}
          >
            {a.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : a.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wide">{a.title}</div>
              <div className="mt-0.5 text-sm leading-snug">{a.message}</div>
            </div>
            <button
              type="button"
              onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== a.id))}
              className="rounded-lg p-1 opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
