'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Images,
  LayoutDashboard,
  LogOut,
  MailCheck,
  MapPin,
  Network,
  Package,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useApp } from './AppProvider';
import { ThemeToggle } from './ThemeToggle';
import { Separator } from './ui/separator';

export const MENU_DEFINITIONS = [
  { id: 'dashboard', href: '/', label: 'Dashboard', desc: 'Ringkasan Bisnis', icon: LayoutDashboard, section: 'main' },
  { id: 'accounting', href: '/accounting', label: 'Akuntansi', desc: 'Jurnal, Kas & Laba Rugi', icon: Wallet, section: 'main' },
  { id: 'stock', href: '/stock', label: 'Stok Barang', desc: 'Koral, Satuan & Timbangan', icon: Boxes, section: 'main' },
  { id: 'fleet', href: '/fleet', label: 'Armada & Driver', desc: 'Truk NOPOL & Status Kirim', icon: Truck, section: 'main' },
  { id: 'documents', href: '/documents', label: 'Nota & Invoice', desc: 'Invoice, Nota & Kwitansi', icon: FileSpreadsheet, section: 'main' },
  { id: 'contacts', href: '/contacts', label: 'Relasi & Maps', desc: 'Pelanggan, Vendor, Instansi', icon: MapPin, section: 'main' },
  { id: 'gallery', href: '/gallery', label: 'Gallery Kerja', desc: 'Bukti Foto & Deskripsi', icon: Images, section: 'main' },
  { id: 'esurat', href: '/esurat', label: 'e-Surat', desc: 'Jalan, Penawaran, PKS', icon: MailCheck, section: 'main' },
  { id: 'assets', href: '/assets', label: 'Aset Perusahaan', desc: 'Kendaraan, Mesin & Surat', icon: Package, section: 'main' },
  { id: 'structural', href: '/structural', label: 'Struktural', desc: 'Direktur, Pegawai & Driver', icon: Network, section: 'main' },
  { id: 'users', href: '/users', label: 'Manajemen User', desc: 'Foto, Verifikasi & Akses', icon: Users, section: 'admin', adminOnly: true },
  { id: 'settings', href: '/settings', label: 'Pengaturan', desc: 'Profil Usaha & Kop Surat', icon: Settings, section: 'admin' },
  { id: 'superadmin', href: '/superadmin', label: 'Panel Superadmin', desc: 'Pantau Akun & Sistem', icon: ShieldCheck, section: 'superadmin', superadminOnly: true },
];

export function SidebarContent({ collapsed = false, onToggleCollapse, onNavigate }) {
  const pathname = usePathname();
  const { user, effectiveUser, isAdmin, isSuperAdmin, canAccess, logout } = useApp();

  const visibleMenus = MENU_DEFINITIONS.filter((m) => {
    if (m.superadminOnly) return isSuperAdmin;
    if (m.adminOnly) return isAdmin;
    return canAccess(m.id);
  });

  const mainMenus = visibleMenus.filter((m) => m.section === 'main');
  const adminMenus = visibleMenus.filter((m) => m.section === 'admin');
  const superMenus = visibleMenus.filter((m) => m.section === 'superadmin');

  const renderGroup = (title, items) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        {!collapsed && (
          <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {title}
          </div>
        )}
        {items.map((m) => {
          const Icon = m.icon;
          const active = pathname === m.href;
          return (
            <Link
              key={m.id}
              href={m.href}
              onClick={() => onNavigate?.(m.id)}
              title={collapsed ? m.label : undefined}
              className={cn(
                'group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-all',
                active
                  ? 'bg-emerald-500/15 text-emerald-300 shadow-sm ring-1 ring-emerald-500/35'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white',
                collapsed && 'justify-center px-2'
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105',
                  active
                    ? 'border-emerald-400/40 bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/40'
                    : 'border-slate-700/70 bg-slate-800/70 text-slate-300 group-hover:border-emerald-500/40 group-hover:text-emerald-300'
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold leading-tight">{m.label}</div>
                  <div className="truncate text-[11px] font-normal text-slate-400">{m.desc}</div>
                </div>
              )}
            </Link>
          );
        })}
      </div>
    );
  };

  const displayAvatar = effectiveUser?.avatar_url || '/images/no-image.svg';

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      {/* Header */}
      <div className={cn('flex items-center justify-between gap-2 px-3 py-4 border-b border-slate-800', collapsed && 'justify-center px-2')}>
        {!collapsed ? (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold tracking-wider text-emerald-300">
                  CV TELAGA ARTA BARAKA
                </div>
                <div className="text-[10px] text-slate-400">Saldo-Q Enterprise</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-xs font-extrabold text-white">
            SQ
          </div>
        )}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:border-emerald-500/50 hover:text-white"
            title={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-2 overflow-y-auto px-2.5 py-3">
        {renderGroup('Menu Utama', mainMenus)}
        {adminMenus.length > 0 && <Separator className="my-2 bg-slate-800" />}
        {renderGroup('Administrasi', adminMenus)}
        {superMenus.length > 0 && <Separator className="my-2 bg-slate-800" />}
        {renderGroup('Superadmin', superMenus)}
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-800 p-3 space-y-2.5">
        {user && (
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2',
              collapsed && 'justify-center p-1.5'
            )}
          >
            <img
              src={displayAvatar}
              alt={user.full_name || user.username}
              className="h-9 w-9 shrink-0 rounded-full border border-emerald-500/30 bg-slate-800 object-cover"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-white">{user.full_name || user.username}</div>
                <div className="truncate text-[11px] capitalize text-slate-400">
                  {user.role} &bull; @{user.username}
                </div>
              </div>
            )}
          </div>
        )}

        <div className={cn('flex items-center gap-2', collapsed && 'flex-col')}>
          <ThemeToggle
            showLabel={!collapsed}
            className={cn(
              'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800',
              !collapsed && 'flex-1 justify-center'
            )}
          />
          <button
            type="button"
            onClick={logout}
            title="Keluar"
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-600 hover:text-white',
              collapsed ? 'w-9 h-9 p-0' : 'flex-1'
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

export function AppSidebar({ collapsed, setCollapsed }) {
  return (
    <aside
      className={cn(
        'no-print hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 border-r border-slate-800 transition-all duration-200',
        collapsed ? 'lg:w-[76px]' : 'lg:w-64'
      )}
    >
      <SidebarContent collapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)} />
    </aside>
  );
}
