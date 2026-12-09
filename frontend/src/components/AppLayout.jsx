'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  Boxes,
  Cpu,
  HardDrive,
  LayoutDashboard,
  Menu,
  Plus,
  ShieldAlert,
  Truck,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApp } from './AppProvider';
import { AppSidebar, SidebarContent } from './AppSidebar';
import { ThemeToggle } from './ThemeToggle';
import { TransactionFormModal } from './TransactionFormModal';
import { Sheet, SheetContent } from './ui/sheet';
import { Button } from './ui/button';
import { Badge } from './ui/badge';

export function AppLayout({ children }) {
  const pathname = usePathname();
  const {
    user,
    isAdmin,
    monitoredUser,
    setMonitoredUser,
    companySettings,
    quickTxModalOpen,
    setQuickTxModalOpen,
    quickTxDefaultType,
    openQuickTx,
    canAccess,
    pendingUsersCount,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    const fetchMetrics = async () => {
      try {
        const data = await apiFetch('/api/system/metrics', { notifyError: false });
        if (alive && data) setMetrics(data);
      } catch {
        // ignore
      }
    };
    fetchMetrics();
    const timer = setInterval(fetchMetrics, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [isAdmin]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Permanent Sidebar */}
      <AppSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

      {/* Mobile & Tablet Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0 border-r border-white/[0.07] bg-[#0c111d]">
          <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Topbar */}
        <header className="no-print sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="lg:hidden shrink-0 rounded-xl"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka Menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold tracking-tight">
                  {companySettings?.company_name || 'CV Telaga Arta Baraka'}
                </div>
                <div className="hidden sm:block truncate text-[11px] text-muted-foreground">
                  {companySettings?.tagline || 'Manajemen Bisnis, Stok Koral & Armada'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && metrics && (
                <div className="hidden md:flex items-center gap-2 rounded-xl border bg-card px-2.5 py-1 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    <Cpu className="h-3.5 w-3.5" />
                    CPU {metrics.cpu_percent}%
                  </span>
                  <span className="text-border">|</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    <HardDrive className="h-3.5 w-3.5" />
                    {metrics.storage_label}
                  </span>
                </div>
              )}

              {user && (
                <Badge variant="outline" className="hidden sm:inline-flex capitalize">
                  {user.role}
                </Badge>
              )}

              <ThemeToggle />
            </div>
          </div>

          {/* Pending User Registration Approval Banner for Administrator */}
          {isAdmin && pendingUsersCount > 0 && pathname !== '/users' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-950 dark:text-sky-100 lg:px-6">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  Ada <strong>{pendingUsersCount} pengajuan pembuatan akun baru</strong> menunggu verifikasi &amp;
                  approval Administrator.
                </span>
              </div>
              <Link
                href="/users"
                className="inline-flex h-7 items-center rounded-lg bg-sky-600 px-3 text-xs font-bold text-white transition hover:bg-sky-700"
              >
                Tinjau Approval
              </Link>
            </div>
          )}

          {/* Yellow Administrator Monitoring Banner */}
          {monitoredUser && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/50 bg-amber-100 px-4 py-2 text-xs text-amber-950 dark:bg-amber-950/70 dark:text-amber-100 lg:px-6">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Mode Pemantauan Administrator: Sedang melihat hak akses akun{' '}
                  <strong>{monitoredUser.full_name}</strong> (@{monitoredUser.username} &bull; {monitoredUser.role})
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 border-amber-600/40 bg-white/80 text-amber-950 hover:bg-white dark:bg-amber-900 dark:text-amber-50"
                onClick={() => setMonitoredUser(null)}
              >
                Kembali ke Data Pribadi
              </Button>
            </div>
          )}
        </header>

        {/* Main Content Area */}
        <main className="flex-1 px-4 py-5 pb-24 lg:px-7 lg:py-6 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile & Tablet Bottom Quick Navigation Bar */}
      <nav
        aria-label="Navigasi Cepat"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t bg-card/95 backdrop-blur-md lg:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-16 px-2">
          <Link
            href="/"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
              pathname === '/' ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Beranda</span>
          </Link>

          <Link
            href="/stock"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
              pathname === '/stock' ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Boxes className="h-5 w-5" />
            <span>Stok</span>
          </Link>

          {/* Floating Center + Action Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => openQuickTx('INCOME')}
              disabled={!canAccess('accounting')}
              title="Catat Transaksi Cepat"
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/35 ring-4 ring-background transition active:scale-95 disabled:opacity-50"
            >
              <Plus className="h-7 w-7" />
            </button>
          </div>

          <Link
            href="/fleet"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
              pathname === '/fleet' ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Truck className="h-5 w-5" />
            <span>Armada</span>
          </Link>

          <Link
            href="/accounting"
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
              pathname === '/accounting' ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            <Wallet className="h-5 w-5" />
            <span>Kas</span>
          </Link>
        </div>
      </nav>

      {/* Global Quick Transaction Modal */}
      <TransactionFormModal
        open={quickTxModalOpen}
        onOpenChange={setQuickTxModalOpen}
        defaultType={quickTxDefaultType}
      />
    </div>
  );
}
