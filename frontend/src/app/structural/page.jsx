'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Edit3,
  LayoutList,
  Mail,
  Network,
  Phone,
  Plus,
  Search,
  Tags,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { compressReceiptImage } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const LEVEL_META = {
  1: { label: 'Level 1 — Pimpinan / Direktur', short: 'Level 1 (Puncak)' },
  2: { label: 'Level 2 — Manajemen / Kepala Divisi', short: 'Level 2 (Manajemen)' },
  3: { label: 'Level 3 — Administrasi & Staf Kantor', short: 'Level 3 (Admin / Staf)' },
  4: { label: 'Level 4 — Operasional & Produksi', short: 'Level 4 (Operasional)' },
  5: { label: 'Level 5 — Armada & Driver', short: 'Level 5 (Driver / Lapangan)' },
  6: { label: 'Level 6 — Tenaga Pendukung / Umum', short: 'Level 6 (Umum)' },
};

const COLOR_PRESETS = [
  { hex: '#047857', name: 'Emerald' },
  { hex: '#0284c7', name: 'Biru' },
  { hex: '#7c3aed', name: 'Ungu' },
  { hex: '#d97706', name: 'Amber' },
  { hex: '#0f766e', name: 'Teal' },
  { hex: '#e11d48', name: 'Merah' },
  { hex: '#475569', name: 'Slate' },
];

export default function StructuralPage() {
  const { companySettings } = useApp();
  const [members, setMembers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filterCategory, setFilterCategory] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('chart'); // 'chart' | 'table'

  // Member create/edit modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    category_name: 'Direktur',
    hierarchy_level: 1,
    position_title: '',
    photo_url: '',
    nip: '',
    phone: '',
    email: '',
    is_active: true,
  });
  const photoInputRef = useRef(null);

  // Inline quick add category inside Member modal
  const [showInlineCat, setShowInlineCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatLevel, setInlineCatLevel] = useState(3);
  const [inlineCatColor, setInlineCatColor] = useState('#059669');

  // Category Manager modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', hierarchy_level: 3, color: '#059669' });

  const loadAll = useCallback(async () => {
    try {
      const [mData, cData] = await Promise.all([
        apiFetch('/api/structural'),
        apiFetch('/api/structural/categories'),
      ]);
      setMembers(mData || []);
      setCategories(cData || []);
    } catch {
      // handled
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const getCategoryColor = (catName, level) => {
    const found = categories.find((c) => c.name.toLowerCase() === String(catName || '').toLowerCase());
    if (found?.color) return found.color;
    if (level === 1) return '#047857';
    if (level === 2) return '#0284c7';
    if (level === 3) return '#7c3aed';
    if (level === 4) return '#d97706';
    if (level === 5) return '#0f766e';
    return '#475569';
  };

  const openNew = () => {
    const firstCat = categories[0] || { name: 'Direktur', hierarchy_level: 1 };
    setEditingId(null);
    setShowInlineCat(false);
    setForm({
      full_name: '',
      category_name: firstCat.name,
      hierarchy_level: firstCat.hierarchy_level || 1,
      position_title: firstCat.name,
      photo_url: '',
      nip: '',
      phone: '',
      email: '',
      is_active: true,
    });
    setShowModal(true);
  };

  const openEdit = (m) => {
    setEditingId(m.id);
    setShowInlineCat(false);
    setForm({
      full_name: m.full_name || '',
      category_name: m.category_name || (m.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai Admin'),
      hierarchy_level: m.hierarchy_level || (m.position_type === 'DIREKTUR' ? 1 : 3),
      position_title: m.position_title || '',
      photo_url: m.photo_url || '',
      nip: m.nip || '',
      phone: m.phone || '',
      email: m.email || '',
      is_active: Boolean(m.is_active),
    });
    setShowModal(true);
  };

  const handleCategoryChange = (catName) => {
    const found = categories.find((c) => c.name === catName);
    setForm((prev) => ({
      ...prev,
      category_name: catName,
      hierarchy_level: found ? found.hierarchy_level : prev.hierarchy_level,
      position_title: !editingId || prev.position_title === prev.category_name ? catName : prev.position_title,
    }));
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file, 640, 0.82);
      setForm((prev) => ({ ...prev, photo_url: compressed }));
    } catch {
      notifyAlert('error', 'Gagal memproses foto profil.', 'Upload Foto');
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleAddInlineCategory = async () => {
    const name = inlineCatName.trim();
    if (!name) {
      notifyAlert('error', 'Nama kategori jabatan wajib diisi.', 'Kategori Jabatan');
      return;
    }
    try {
      const created = await apiFetch('/api/structural/categories', {
        method: 'POST',
        body: {
          name,
          hierarchy_level: Number(inlineCatLevel) || 3,
          color: inlineCatColor || '#059669',
        },
        notifySuccess: true,
        successTitle: 'Kategori Ditambahkan',
      });
      await loadAll();
      setForm((prev) => ({
        ...prev,
        category_name: created?.name || name,
        hierarchy_level: created?.hierarchy_level || Number(inlineCatLevel) || 3,
        position_title: !prev.position_title || prev.position_title === prev.category_name ? name : prev.position_title,
      }));
      setInlineCatName('');
      setShowInlineCat(false);
    } catch {
      // handled
    }
  };

  const handleCreateCategoryModal = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) {
      notifyAlert('error', 'Nama kategori jabatan wajib diisi.', 'Validasi');
      return;
    }
    try {
      await apiFetch('/api/structural/categories', {
        method: 'POST',
        body: {
          name: catForm.name.trim(),
          hierarchy_level: Number(catForm.hierarchy_level) || 3,
          color: catForm.color || '#059669',
        },
        notifySuccess: true,
        successTitle: 'Kategori Ditambahkan',
      });
      setCatForm({ name: '', hierarchy_level: 3, color: '#059669' });
      await loadAll();
    } catch {
      // handled
    }
  };

  const handleDeleteCategory = async (c) => {
    if (!confirm(`Hapus kategori jabatan "${c.name}"?`)) return;
    try {
      await apiFetch(`/api/structural/categories/${c.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Kategori Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const saveMember = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      notifyAlert('error', 'Nama lengkap wajib diisi.', 'Validasi Struktural');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        full_name: form.full_name.trim(),
        category_name: form.category_name.trim() || 'Pegawai Admin',
        hierarchy_level: Number(form.hierarchy_level) || 3,
        position_title: form.position_title.trim() || form.category_name.trim(),
      };
      if (editingId) {
        await apiFetch(`/api/structural/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Struktural Diperbarui',
        });
      } else {
        await apiFetch('/api/structural', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'Struktural Ditambahkan',
        });
      }
      setShowModal(false);
      await loadAll();
    } catch {
      // handled
    } finally {
      setSubmitting(false);
    }
  };

  const deleteMember = async (m) => {
    if (!confirm(`Hapus "${m.full_name}" dari data Struktural?`)) return;
    try {
      await apiFetch(`/api/structural/${m.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Struktural Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  // Filtered members
  const filteredMembers = members.filter((m) => {
    if (filterCategory && (m.category_name || '').toLowerCase() !== filterCategory.toLowerCase()) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${m.full_name} ${m.category_name} ${m.position_title} ${m.nip} ${m.phone} ${m.email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Group by hierarchy_level (1 -> 6) for top-to-bottom Org Chart
  const groupedLevels = [1, 2, 3, 4, 5, 6]
    .map((lvl) => ({
      level: lvl,
      meta: LEVEL_META[lvl],
      items: filteredMembers.filter((m) => (m.hierarchy_level || 3) === lvl),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <ProtectedPage menuId="structural">
      <div className="space-y-5">
        {/* Header with 1 Single Add Button + Category Manager */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <Network className="h-6 w-6 text-primary" />
              Struktur Organisasi Perusahaan
            </h1>
            <p className="text-sm text-muted-foreground">
              Bagan struktural lengkap dengan foto profil dari Direktur hingga jajaran manajemen, admin, operasional,
              dan driver.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setCatModalOpen(true)}>
              <Tags className="h-4 w-4" />
              Kategori Jabatan ({categories.length})
            </Button>
            <Button size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Tambah Data Struktural
            </Button>
          </div>
        </div>

        {/* Filter & View Switcher Bar */}
        <Card>
          <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative max-w-xs flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9 h-9"
                  placeholder="Cari nama, jabatan, NIP..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterCategory('')}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    filterCategory === ''
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'bg-background text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Semua ({members.length})
                </button>
                {categories.map((c) => {
                  const count = members.filter(
                    (m) => (m.category_name || '').toLowerCase() === c.name.toLowerCase()
                  ).length;
                  const active = filterCategory.toLowerCase() === c.name.toLowerCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFilterCategory(active ? '' : c.name)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? '#ffffff' : c.color }}
                      />
                      {c.name} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="inline-flex rounded-xl border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'chart'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                Bagan Hierarki
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'table'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                Tabel Daftar
              </button>
            </div>
          </CardContent>
        </Card>

        {viewMode === 'chart' ? (
          /* PROFESSIONAL TOP-TO-BOTTOM ORGANIZATIONAL HIERARCHY CHART */
          <Card className="overflow-hidden border bg-gradient-to-b from-card via-card to-muted/20">
            <CardContent className="p-6 sm:p-8">
              {/* Top Company Emblem */}
              <div className="flex flex-col items-center text-center mb-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
                  <Building2 className="h-3.5 w-3.5" />
                  {companySettings.company_name || 'CV. TELAGA ARTA BARAKA'}
                </div>
                <h2 className="mt-2 text-lg font-extrabold tracking-tight">Bagan Struktur Organisasi</h2>
                <p className="text-xs text-muted-foreground">
                  Susunan kepemimpinan dan tim operasional dari tingkat Pimpinan hingga Pelaksana Lapangan
                </p>
              </div>

              {groupedLevels.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                    <Network className="h-6 w-6" />
                  </div>
                  <div className="text-sm font-bold">Belum ada data struktural</div>
                  <p className="text-xs text-muted-foreground">
                    Klik tombol <strong>+ Tambah Data Struktural</strong> untuk menambahkan Direktur, Pegawai Admin,
                    atau Driver.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  {groupedLevels.map((group, gIdx) => {
                    const isApex = group.level === 1;
                    return (
                      <div key={group.level} className="w-full flex flex-col items-center">
                        {/* Vertical Connector Line from Previous Tier */}
                        {gIdx > 0 && (
                          <div className="flex flex-col items-center">
                            <div className="h-7 w-0.5 bg-gradient-to-b from-emerald-500/70 to-border" />
                            <div className="h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-emerald-500/15" />
                            <div className="h-3 w-0.5 bg-border" />
                          </div>
                        )}

                        {/* Tier Header Pill */}
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-background px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground shadow-sm">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: getCategoryColor(group.items[0]?.category_name, group.level) }}
                          />
                          {group.meta.label}
                          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-foreground tabular-nums">
                            {group.items.length}
                          </span>
                        </div>

                        {/* Horizontal Branch Line for Multi-Node Tier */}
                        {group.items.length > 1 && (
                          <div className="hidden sm:block w-full max-w-4xl px-12 mb-3">
                            <div className="h-px w-full bg-gradient-to-r from-transparent via-border to-transparent" />
                          </div>
                        )}

                        {/* Member Cards Row */}
                        <div
                          className={`flex flex-wrap justify-center gap-4 w-full ${
                            isApex ? 'max-w-3xl' : 'max-w-6xl'
                          }`}
                        >
                          {group.items.map((m) => {
                            const accent = getCategoryColor(m.category_name, m.hierarchy_level);
                            const avatarSrc = m.photo_url || '/images/no-image.svg';
                            const isDelivering = m.duty_status === 'DELIVERING';
                            return (
                              <div
                                key={m.id}
                                className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                                  isApex
                                    ? 'w-full max-w-[310px] ring-2 ring-emerald-500/25 shadow-md'
                                    : 'w-full sm:w-[265px] shadow-sm'
                                }`}
                              >
                                {/* Top Colored Accent Bar */}
                                <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />

                                {/* Hover Action Buttons */}
                                <div className="absolute right-2.5 top-3.5 flex items-center gap-1 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => openEdit(m)}
                                    title="Edit data"
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border bg-background/95 text-muted-foreground shadow-sm hover:text-primary hover:border-primary/40"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteMember(m)}
                                    title="Hapus data"
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border bg-background/95 text-muted-foreground shadow-sm hover:text-destructive hover:border-destructive/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <div className="p-4 flex flex-col items-center text-center">
                                  {/* Portrait Photo */}
                                  <div className="relative mb-3">
                                    <div
                                      className={`overflow-hidden rounded-2xl border-2 bg-muted shadow-sm ${
                                        isApex ? 'h-20 w-20' : 'h-16 w-16'
                                      }`}
                                      style={{ borderColor: accent }}
                                    >
                                      <img
                                        src={avatarSrc}
                                        alt={m.full_name}
                                        className="h-full w-full object-cover"
                                        onError={(e) => {
                                          e.currentTarget.src = '/images/no-image.svg';
                                        }}
                                      />
                                    </div>
                                    <span
                                      title={m.is_active ? 'Aktif' : 'Nonaktif'}
                                      className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-card ${
                                        m.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                                      }`}
                                    />
                                  </div>

                                  {/* Category Pill */}
                                  <span
                                    className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm"
                                    style={{ backgroundColor: accent }}
                                  >
                                    {m.category_name || m.position_type}
                                  </span>

                                  {/* Name & Title */}
                                  <h3 className={`mt-2 font-extrabold leading-snug ${isApex ? 'text-base' : 'text-sm'}`}>
                                    {m.full_name}
                                  </h3>
                                  <div className="text-xs font-semibold text-muted-foreground">
                                    {m.position_title || m.category_name}
                                  </div>

                                  {/* NIP / Contact Metadata */}
                                  <div className="mt-3 w-full space-y-1 border-t pt-2.5 text-[11px] text-muted-foreground">
                                    {m.nip && (
                                      <div className="font-mono text-[10px] font-semibold text-foreground/80">
                                        ID / NIP: {m.nip}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                                      {m.phone && (
                                        <span className="inline-flex items-center gap-1">
                                          <Phone className="h-3 w-3 text-primary" />
                                          {m.phone}
                                        </span>
                                      )}
                                      {m.email && (
                                        <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                                          <Mail className="h-3 w-3 text-primary" />
                                          {m.email}
                                        </span>
                                      )}
                                      {!m.phone && !m.email && <span>Kontak belum diisi</span>}
                                    </div>
                                  </div>

                                  {/* Status Strip */}
                                  <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                        isDelivering
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {isDelivering ? (
                                        <>
                                          <Truck className="h-3 w-3" />
                                          Mengirim ({m.current_vehicle_plate || 'Truk'})
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck className="h-3 w-3" />
                                          Standby Kantor
                                        </>
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* MODERN TABLE VIEW */
          <Card>
            <CardContent className="p-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Foto</TableHead>
                    <TableHead>Nama Lengkap</TableHead>
                    <TableHead>Kategori &amp; Jabatan</TableHead>
                    <TableHead>Level Hierarki</TableHead>
                    <TableHead>Kontak &amp; NIP</TableHead>
                    <TableHead>Status Tugas</TableHead>
                    <TableHead className="text-center">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMembers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                        Belum ada data Struktural yang cocok.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMembers.map((m) => {
                      const accent = getCategoryColor(m.category_name, m.hierarchy_level);
                      return (
                        <TableRow key={m.id}>
                          <TableCell>
                            <div
                              className="h-10 w-10 overflow-hidden rounded-xl border-2 bg-muted"
                              style={{ borderColor: accent }}
                            >
                              <img
                                src={m.photo_url || '/images/no-image.svg'}
                                alt={m.full_name}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.src = '/images/no-image.svg';
                                }}
                              />
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-bold">{m.full_name}</div>
                            <Badge variant={m.is_active ? 'success' : 'secondary'} className="mt-0.5 text-[10px]">
                              {m.is_active ? 'Aktif' : 'Nonaktif'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1 items-start">
                              <span
                                className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                                style={{ backgroundColor: accent }}
                              >
                                {m.category_name || m.position_type}
                              </span>
                              <span className="text-xs font-medium text-muted-foreground">{m.position_title}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-muted-foreground">
                            {LEVEL_META[m.hierarchy_level || 3]?.short || `Level ${m.hierarchy_level || 3}`}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{m.phone || '-'}</div>
                            {m.email && <div className="text-muted-foreground">{m.email}</div>}
                            {m.nip && <div className="font-mono text-[11px] text-muted-foreground">NIP: {m.nip}</div>}
                          </TableCell>
                          <TableCell>
                            <Badge variant={m.duty_status === 'DELIVERING' ? 'warning' : 'success'}>
                              {m.duty_status === 'DELIVERING'
                                ? `MENGIRIM (${m.current_vehicle_plate || 'Truk'})`
                                : 'STANDBY KANTOR'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="inline-flex gap-1">
                              <Button size="icon" variant="ghost" onClick={() => openEdit(m)}>
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => deleteMember(m)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Unified Add / Edit Structural Member Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Data Struktural' : 'Tambah Data Struktural'}</DialogTitle>
            <DialogDescription>
              Lengkapi foto profil, pilih atau tambahkan kategori jabatan, dan tentukan urutan hierarki dari atas ke
              bawah.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveMember} className="space-y-4">
            {/* Photo Upload Block */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/30 p-3.5">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-primary/40 bg-background shadow-sm">
                <img
                  src={form.photo_url || '/images/no-image.svg'}
                  alt="Preview Foto"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.src = '/images/no-image.svg';
                  }}
                />
              </div>
              <div className="flex-1 space-y-2 min-w-[200px]">
                <div className="text-xs font-bold">Foto Profil Struktural (Opsional)</div>
                <p className="text-[11px] text-muted-foreground">
                  Upload foto formal agar tampil rapi di bagan organisasi. Jika kosong, akan tampil gambar default.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {form.photo_url ? 'Ganti Foto' : 'Upload Foto'}
                  </Button>
                  {form.photo_url && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setForm((prev) => ({ ...prev, photo_url: '' }))}
                    >
                      <X className="h-3.5 w-3.5" />
                      Hapus Foto
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Nama Lengkap *</Label>
              <Input
                placeholder="Contoh: H. Ahmad / Dani / Zaki"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
              />
            </div>

            {/* Kategori Jabatan + Inline Quick Add */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Kategori Jabatan *</Label>
                <button
                  type="button"
                  onClick={() => setShowInlineCat((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showInlineCat ? 'Tutup Form Kategori' : 'Tambah Kategori Baru'}
                </button>
              </div>

              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-medium"
                value={form.category_name}
                onChange={(e) => handleCategoryChange(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} (Level {c.hierarchy_level})
                  </option>
                ))}
                {form.category_name &&
                  !categories.some((c) => c.name.toLowerCase() === form.category_name.toLowerCase()) && (
                    <option value={form.category_name}>{form.category_name}</option>
                  )}
              </select>

              {showInlineCat && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                  <div className="text-xs font-bold text-primary">Tambah Kategori Jabatan Baru</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Contoh: Driver / Pegawai Admin / Kepala Pabrik"
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                    />
                    <select
                      className="flex h-10 rounded-xl border border-input bg-background px-3 py-2 text-xs font-medium"
                      value={inlineCatLevel}
                      onChange={(e) => setInlineCatLevel(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4, 5, 6].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {LEVEL_META[lvl].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground">Warna:</span>
                      {COLOR_PRESETS.map((cp) => (
                        <button
                          key={cp.hex}
                          type="button"
                          onClick={() => setInlineCatColor(cp.hex)}
                          className={`h-5 w-5 rounded-full border-2 transition ${
                            inlineCatColor === cp.hex ? 'border-foreground scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: cp.hex }}
                          title={cp.name}
                        />
                      ))}
                    </div>
                    <Button type="button" size="sm" onClick={handleAddInlineCategory}>
                      Simpan &amp; Pilih Kategori
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Jabatan Detail</Label>
                <Input
                  placeholder="Contoh: Direktur Utama / Admin Keuangan / Driver Dump Truck"
                  value={form.position_title}
                  onChange={(e) => setForm({ ...form, position_title: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tingkat Hierarki (Atas &rarr; Bawah)</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.hierarchy_level}
                  onChange={(e) => setForm({ ...form, hierarchy_level: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {LEVEL_META[lvl].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>NIP / ID</Label>
                <Input value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>No. HP / WA</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="accent-emerald-600"
              />
              Aktif untuk penandatangan Dokumen/e-Surat &amp; Monitoring Driver
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Data Struktural'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manage Position Categories Modal */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Kelola Kategori Jabatan</DialogTitle>
            <DialogDescription>
              Tambahkan kategori jabatan seperti Direktur, Pegawai Admin, Operator, atau Driver beserta tingkat
              hierarkinya (Level 1 paling atas s/d Level 6).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateCategoryModal} className="space-y-3 rounded-xl border bg-muted/30 p-3.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Nama Kategori *</Label>
                <Input
                  placeholder="Contoh: Driver / Pegawai Admin"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tingkat Hierarki</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-medium"
                  value={catForm.hierarchy_level}
                  onChange={(e) => setCatForm({ ...catForm, hierarchy_level: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {LEVEL_META[lvl].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Warna Badge:</span>
                {COLOR_PRESETS.map((cp) => (
                  <button
                    key={cp.hex}
                    type="button"
                    onClick={() => setCatForm({ ...catForm, color: cp.hex })}
                    className={`h-5 w-5 rounded-full border-2 transition ${
                      catForm.color === cp.hex ? 'border-foreground scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: cp.hex }}
                    title={cp.name}
                  />
                ))}
              </div>
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Tambah Kategori
              </Button>
            </div>
          </form>

          <div className="space-y-2 pt-1">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <div>
                    <div className="font-bold text-xs">{c.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {LEVEL_META[c.hierarchy_level]?.label || `Level ${c.hierarchy_level}`}
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:bg-destructive/10"
                  onClick={() => handleDeleteCategory(c)}
                  title="Hapus kategori"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
