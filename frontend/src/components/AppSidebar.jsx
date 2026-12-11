'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Images,
  LayoutDashboard,
  LogOut,
  MailCheck,
  MapPin,
  Network,
  Package,
  Receipt,
  Scale,
  Settings,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useApp } from './AppProvider';
import { ThemeToggle } from './ThemeToggle';

export const MENU_DEFINITIONS = [
  { id: 'dashboard', href: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'finance' },
  {
    id: 'accounting',
    href: '/accounting?view=transactions',
    basePath: '/accounting',
    paramKey: 'view',
    defaultParam: 'transactions',
    label: 'Laporan',
    icon: BarChart3,
    group: 'finance',
    children: [
      { id: 'transactions', href: '/accounting?view=transactions', label: 'Akuntansi (Buku Kas)', icon: Wallet },
      { id: 'laba_rugi', href: '/accounting?view=laba_rugi', label: 'Laba Rugi', icon: TrendingUp },
      { id: 'neraca', href: '/accounting?view=neraca', label: 'Neraca', icon: Scale },
      { id: 'aktiva_tetap', href: '/accounting?view=aktiva_tetap', label: 'Daftar Aktiva Tetap', icon: Building2 },
      { id: 'pajak', href: '/accounting?view=pajak', label: 'Laporan Pajak', icon: Receipt },
      { id: 'accounts', href: '/accounting?view=accounts', label: 'Akun Perkiraan (COA)', icon: BookOpen },
    ],
  },
  {
    id: 'documents',
    href: '/documents?type=NOTA',
    basePath: '/documents',
    paramKey: 'type',
    defaultParam: 'INVOICE',
    label: 'Penjualan',
    icon: ShoppingBag,
    group: 'finance',
    children: [
      { id: 'NOTA', href: '/documents?type=NOTA', label: 'Nota', icon: FileText },
      { id: 'KWITANSI', href: '/documents?type=KWITANSI', label: 'Kwitansi', icon: Receipt },
      { id: 'INVOICE', href: '/documents?type=INVOICE', label: 'Invoice', icon: FileSpreadsheet },
    ],
  },

  { id: 'stock', href: '/stock', label: 'Stok Barang', icon: Boxes, group: 'operations' },
  { id: 'fleet', href: '/fleet', label: 'Armada & Driver', icon: Truck, group: 'operations' },
  { id: 'deliveries', href: '/deliveries', label: 'Data Pengiriman', icon: ClipboardList, group: 'operations' },
  { id: 'contacts', href: '/contacts', label: 'Data Customer', icon: MapPin, group: 'operations' },

  { id: 'assets', href: '/assets', label: 'Aset Perusahaan', icon: Package, group: 'company' },
  { id: 'structural', href: '/structural', label: 'Struktural', icon: Network, group: 'company' },
  { id: 'esurat', href: '/esurat', label: 'e-Surat', icon: MailCheck, group: 'company', hidden: true },
  { id: 'gallery', href: '/gallery', label: 'Gallery Kerja', icon: Images, group: 'company' },

  { id: 'users', href: '/users', label: 'Manajemen User', icon: Users, group: 'system', adminOnly: true },
  { id: 'settings', href: '/settings', label: 'Pengaturan', icon: Settings, group: 'system' },
];

const NAV_GROUPS = [
  { key: 'finance', title: 'Keuangan & Laporan' },
  { key: 'operations', title: 'Operasional & Logistik' },
  { key: 'company', title: 'Perusahaan & Arsip' },
  { key: 'system', title: 'Sistem' },
];

function SidebarContentInner({ collapsed = false, onToggleCollapse, onNavigate }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, effectiveUser, isAdmin, canAccess, logout, pendingUsersCount } = useApp();

  const [openMenus, setOpenMenus] = useState({ accounting: true, documents: true });

  useEffect(() => {
    MENU_DEFINITIONS.forEach((m) => {
      if (m.children && pathname === (m.basePath || m.href)) {
        setOpenMenus((prev) => (prev[m.id] ? prev : { ...prev, [m.id]: true }));
      }
    });
  }, [pathname]);

  const toggleSubmenu = (id) => {
    setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleMenus = MENU_DEFINITIONS.filter((m) => {
    if (m.hidden) return false;
    if (m.adminOnly) return isAdmin;
    return canAccess(m.id);
  });

  const displayAvatar = effectiveUser?.avatar_url || '/images/no-image.svg';

  return (
    <div className="flex h-full flex-col bg-[#0c111d] text-slate-300 select-none">
      {/* Top Brand Header — Pure Typographic, Tanpa Icon */}
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-4',
          collapsed && 'flex-col justify-center gap-2.5 px-2 py-3.5'
        )}
      >
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 leading-none">
              APLIKASI
            </div>
            <div className="mt-1.5 text-[13.5px] font-semibold tracking-tight text-white leading-snug">
              Manajemen Keuangan dan Bisnis
            </div>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-[11px] font-bold tracking-[0.18em] text-emerald-400">APP</div>
            <div className="text-[9px] font-semibold text-slate-400">MKB</div>
          </div>
        )}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-slate-400 transition-colors hover:border-white/[0.16] hover:bg-white/[0.07] hover:text-white"
            title={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* Grouped Navigation with Tree Submenus */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.2)_transparent]">
        {NAV_GROUPS.map((grp, groupIdx) => {
          const items = visibleMenus.filter((m) => m.group === grp.key);
          if (items.length === 0) return null;

          return (
            <div key={grp.key} className="space-y-0.5">
              {!collapsed ? (
                <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {grp.title}
                </div>
              ) : (
                groupIdx > 0 && <div className="mx-2 my-2 border-t border-white/[0.07]" />
              )}

              {items.map((m) => {
                const Icon = m.icon;
                const hasChildren = Array.isArray(m.children) && m.children.length > 0;
                const isGroupActive = hasChildren
                  ? pathname === (m.basePath || m.href)
                  : pathname === m.href;
                const isExpanded = Boolean(openMenus[m.id]);

                if (hasChildren && !collapsed) {
                  return (
                    <div key={m.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => toggleSubmenu(m.id)}
                        className={cn(
                          'group relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors duration-150',
                          isGroupActive
                            ? 'bg-white/[0.06] font-semibold text-white'
                            : 'font-medium text-slate-300 hover:bg-white/[0.04] hover:text-white'
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isGroupActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                          )}
                        />
                        <span className="truncate flex-1 text-left">{m.label}</span>
                        <ChevronDown
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150',
                            !isExpanded && '-rotate-90'
                          )}
                        />
                      </button>

                      {isExpanded && (
                        <div className="ml-4 mt-0.5 space-y-0.5 border-l border-white/[0.09] pl-2.5">
                          {m.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const activeParamVal =
                              pathname === (m.basePath || m.href)
                                ? searchParams.get(m.paramKey || 'view') || m.defaultParam || ''
                                : '';
                            const subActive =
                              pathname === (m.basePath || m.href) &&
                              activeParamVal.toUpperCase() === String(sub.id).toUpperCase();
                            return (
                              <Link
                                key={sub.id}
                                href={sub.href}
                                onClick={() => onNavigate?.(sub.id)}
                                className={cn(
                                  'group relative flex h-8 items-center gap-2 rounded-md px-2 text-[12.5px] transition-colors duration-150',
                                  subActive
                                    ? 'bg-emerald-500/15 font-semibold text-emerald-300'
                                    : 'font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                                )}
                              >
                                {subActive && (
                                  <span className="absolute -left-[11px] top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-r-full bg-emerald-400" />
                                )}
                                <SubIcon
                                  className={cn(
                                    'h-3.5 w-3.5 shrink-0 transition-colors',
                                    subActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                                  )}
                                />
                                <span className="truncate">{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={m.id}
                    href={m.href}
                    onClick={() => onNavigate?.(m.id)}
                    title={collapsed ? m.label : undefined}
                    className={cn(
                      'group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors duration-150',
                      isGroupActive
                        ? 'bg-white/[0.08] font-semibold text-white'
                        : 'font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                      collapsed && 'justify-center px-0'
                    )}
                  >
                    {isGroupActive && (
                      <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-emerald-400" />
                    )}
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        isGroupActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300'
                      )}
                    />
                    {!collapsed && <span className="truncate flex-1">{m.label}</span>}
                    {m.id === 'users' && pendingUsersCount > 0 && (
                      <span
                        className={cn(
                          'flex items-center justify-center rounded-full bg-amber-500 font-bold text-slate-950 tabular-nums',
                          collapsed
                            ? 'absolute right-1.5 top-1 h-4 min-w-[16px] px-1 text-[9px]'
                            : 'h-5 min-w-[20px] px-1.5 text-[10px]'
                        )}
                        title={`${pendingUsersCount} akun menunggu approval`}
                      >
                        {pendingUsersCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Compact Developer-Grade Footer */}
      <div className="border-t border-white/[0.07] bg-black/20 p-2.5 space-y-2">
        {user && (
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-2',
              collapsed && 'justify-center px-1.5 py-1.5'
            )}
          >
            <img
              src={displayAvatar}
              alt={user.full_name || user.username}
              className="h-8 w-8 shrink-0 rounded-full border border-white/10 bg-slate-800 object-cover"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-100 leading-tight">
                  {user.full_name || user.username}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  <span className="capitalize truncate">{user.role}</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className={cn('flex items-center gap-1.5', collapsed && 'flex-col')}>
          <ThemeToggle
            showLabel={!collapsed}
            className={cn(
              'h-8 rounded-lg border border-white/[0.08] bg-white/[0.03] text-xs font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white',
              collapsed ? 'w-8 p-0 justify-center' : 'flex-1 justify-center'
            )}
          />
          <button
            type="button"
            onClick={logout}
            title="Keluar"
            className={cn(
              'flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300',
              collapsed ? 'w-8 p-0' : 'flex-1'
            )}
          >
            <LogOut className="h-3.5 w-3.5" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SidebarContent(props) {
  return (
    <Suspense fallback={<div className="h-full bg-[#0c111d]" />}>
      <SidebarContentInner {...props} />
    </Suspense>
  );
}

export function AppSidebar({ collapsed, setCollapsed }) {
  return (
    <aside
      className={cn(
        'no-print hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 border-r border-white/[0.07] bg-[#0c111d] transition-[width] duration-200',
        collapsed ? 'lg:w-[68px]' : 'lg:w-64'
      )}
    >
      <SidebarContent collapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)} />
    </aside>
  );
}
