'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Clock, Edit3, Eye, Plus, ShieldCheck, Trash2, UserX, X } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { compressImageFile, formatFileSize } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const MENU_OPTIONS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'accounting', label: 'Akuntansi & Laporan Keuangan' },
  { id: 'stock', label: 'Stok Barang & Timbangan' },
  { id: 'fleet', label: 'Armada Truk & Driver' },
  { id: 'deliveries', label: 'Data Pengiriman Material' },
  { id: 'contacts', label: 'Data Customer' },
  { id: 'documents', label: 'Penjualan (Nota, Kwitansi & Invoice)' },
  { id: 'gallery', label: 'Gallery Pengerjaan' },
  { id: 'esurat', label: 'e-Surat Digital' },
  { id: 'assets', label: 'Aset Perusahaan' },
  { id: 'structural', label: 'Struktural & Driver' },
  { id: 'settings', label: 'Pengaturan Usaha' },
];

const ROLE_OPTIONS = [
  { id: 'pegawai', label: 'Pegawai' },
  { id: 'keuangan', label: 'Keuangan' },
  { id: 'operator', label: 'Operator' },
  { id: 'administrator', label: 'Administrator (Akses Penuh)' },
];

export default function UsersPage() {
  const { user: currentUser, refreshAuth, monitoredUser, setMonitoredUser, refreshPendingUsers } = useApp();
  const [users, setUsers] = useState([]);
  const [filterTab, setFilterTab] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [form, setForm] = useState({
    username: '',
    password: '',
    new_password: '',
    full_name: '',
    email: '',
    role: 'pegawai',
    status: 'ACTIVE',
    allowed_menus: ['dashboard', 'contacts', 'documents', 'gallery', 'esurat', 'assets', 'stock', 'fleet', 'deliveries'],
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarNote, setAvatarNote] = useState('');
  const [compressingAvatar, setCompressingAvatar] = useState(false);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const avatarInputRef = useRef(null);

  const loadUsers = useCallback(async () => {
    try {
      const list = await apiFetch('/api/users');
      setUsers(list || []);
    } catch {
      // handled
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openNewUser = () => {
    setEditingUser(null);
    setForm({
      username: '',
      password: '',
      new_password: '',
      full_name: '',
      email: '',
      role: 'pegawai',
      status: 'ACTIVE',
      allowed_menus: ['dashboard', 'contacts', 'documents', 'gallery', 'esurat', 'assets', 'stock', 'fleet', 'deliveries'],
    });
    setAvatarFile(null);
    setAvatarPreview('');
    setAvatarNote('');
    setRemoveAvatar(false);
    setShowModal(true);
  };

  const openEditOrVerify = (u, forceActive = false) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      password: '',
      new_password: '',
      full_name: u.full_name,
      email: u.email || '',
      role: u.role === 'admin' ? 'administrator' : u.role || 'pegawai',
      status: forceActive ? 'ACTIVE' : u.status || 'ACTIVE',
      allowed_menus: Array.isArray(u.allowed_menus) ? [...u.allowed_menus] : ['dashboard'],
    });
    setAvatarFile(null);
    setAvatarPreview(u.avatar_url || '');
    setAvatarNote('');
    setRemoveAvatar(false);
    setShowModal(true);
  };

  const handleAvatarSelect = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setCompressingAvatar(true);
    setAvatarNote('Mengompres foto otomatis...');
    try {
      const res = await compressImageFile(f, { maxDim: 800, maxBytes: 350 * 1024 });
      if (!res) return;
      setAvatarFile(res.file);
      setAvatarPreview(res.previewUrl);
      setRemoveAvatar(false);
      if (res.wasCompressed) {
        setAvatarNote(
          `Auto-compress aktif: ${formatFileSize(res.originalSize)} → ${formatFileSize(res.compressedSize)}`
        );
      } else {
        setAvatarNote(`Siap diunggah (${formatFileSize(res.compressedSize)})`);
      }
    } catch (err) {
      setAvatarNote('');
      notifyAlert('error', err?.message || 'Gagal memproses foto yang dipilih.', 'Upload Foto');
    } finally {
      setCompressingAvatar(false);
    }
  };

  const handleClearAvatar = () => {
    setAvatarFile(null);
    setAvatarPreview('');
    setAvatarNote('');
    setRemoveAvatar(true);
    if (avatarInputRef.current) avatarInputRef.current.value = '';
  };

  const toggleMenu = (menuId) => {
    setForm((prev) => ({
      ...prev,
      allowed_menus: prev.allowed_menus.includes(menuId)
        ? prev.allowed_menus.filter((m) => m !== menuId)
        : [...prev.allowed_menus, menuId],
    }));
  };

  const setPresetMenus = (preset) => {
    if (preset === 'all') {
      setForm((prev) => ({ ...prev, allowed_menus: MENU_OPTIONS.map((m) => m.id) }));
    } else if (preset === 'pegawai') {
      setForm((prev) => ({
        ...prev,
        allowed_menus: ['dashboard', 'contacts', 'documents', 'gallery', 'esurat', 'assets', 'stock', 'fleet', 'deliveries'],
      }));
    } else {
      setForm((prev) => ({ ...prev, allowed_menus: [] }));
    }
  };

  const saveUser = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      notifyAlert('error', 'Nama lengkap wajib diisi.', 'Validasi User');
      return;
    }

    const fd = new FormData();
    fd.append('full_name', form.full_name.trim());
    fd.append('email', form.email.trim());
    fd.append('role', form.role);
    fd.append('status', form.status);
    fd.append('allowed_menus', JSON.stringify(form.allowed_menus));
    if (avatarFile) {
      fd.append('avatar', avatarFile);
    }
    if (removeAvatar) {
      fd.append('remove_avatar', '1');
    }

    if (!editingUser) {
      if (!form.username.trim() || form.password.length < 6) {
        notifyAlert('error', 'Username wajib diisi dan password minimal 6 karakter.', 'Validasi User');
        return;
      }
      fd.append('username', form.username.trim());
      fd.append('password', form.password);

      try {
        await apiFetch('/api/users', {
          method: 'POST',
          body: fd,
          isFormData: true,
          notifySuccess: true,
          successTitle: 'User Ditambahkan',
        });
        setShowModal(false);
        await loadUsers();
        await refreshPendingUsers();
      } catch {
        // handled
      }
      return;
    }

    if (form.new_password) {
      fd.append('new_password', form.new_password);
    }

    try {
      await apiFetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: form.status === 'ACTIVE' && editingUser.status === 'PENDING' ? 'User Diverifikasi' : 'User Diperbarui',
      });
      setShowModal(false);
      await loadUsers();
      await refreshPendingUsers();
      if (currentUser?.id === editingUser.id) {
        await refreshAuth();
      }
    } catch {
      // handled
    }
  };

  const quickReject = async (u) => {
    if (!confirm(`Tolak (tidak izinkan) pembuatan akun "${u.full_name}" (@${u.username})?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}/verify`, {
        method: 'POST',
        body: { status: 'REJECTED', role: u.role },
        notifySuccess: true,
        successTitle: 'Pengajuan Ditolak',
      });
      await loadUsers();
      await refreshPendingUsers();
    } catch {
      // handled
    }
  };

  const deleteUser = async (u) => {
    if (!confirm(`Hapus akun pengguna "${u.full_name}" (@${u.username})?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'User Dihapus',
      });
      await loadUsers();
      await refreshPendingUsers();
    } catch {
      // handled
    }
  };

  const isAdminRole = (role) => role === 'administrator' || role === 'admin';
  const pendingUsers = users.filter((u) => u.status === 'PENDING');
  const pendingCount = pendingUsers.length;
  const filteredUsers = users.filter((u) => (filterTab === 'ALL' ? true : u.status === filterTab));

  return (
    <ProtectedPage menuId="users">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Manajemen User &amp; Hak Akses</h1>
            <p className="text-sm text-muted-foreground">
              Kelola akun, upload foto profil opsional (tampil &ldquo;No Image&rdquo; jika belum diupload), verifikasi &amp; hak akses menu.
            </p>
          </div>
          <Button size="sm" onClick={openNewUser}>
            <Plus className="h-4 w-4" />
            Tambah User Baru
          </Button>
        </div>

        {/* Dedicated Admin Approval Queue Card */}
        {pendingCount > 0 && (
          <Card className="border-amber-500/40 bg-amber-500/[0.06]">
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                      Menunggu Approval Administrator ({pendingCount} Pengajuan Akun Baru)
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Tentukan apakah pendaftaran akun di bawah ini diizinkan (Approve) atau ditolak.
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {pendingUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={u.avatar_url || '/images/no-image.svg'}
                        alt={u.full_name}
                        className="h-10 w-10 shrink-0 rounded-xl border bg-muted object-cover"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{u.full_name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          @{u.username} {u.email ? `• ${u.email}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button size="sm" variant="success" onClick={() => openEditOrVerify(u, true)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Izinkan (Approve)
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => quickReject(u)}>
                        <UserX className="h-3.5 w-3.5" />
                        Tolak
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs value={filterTab} onValueChange={setFilterTab}>
          <TabsList>
            <TabsTrigger value="ALL">Semua User ({users.length})</TabsTrigger>
            <TabsTrigger value="PENDING">
              Menunggu Verifikasi
              {pendingCount > 0 && (
                <span className="ml-1.5 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-white">
                  {pendingCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="ACTIVE">Aktif</TabsTrigger>
            <TabsTrigger value="REJECTED">Ditolak</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card>
          <CardContent className="p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Foto</TableHead>
                  <TableHead>Pengguna</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Menu yang Tampil</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      Tidak ada data user pada filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUsers.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <img
                          src={u.avatar_url || '/images/no-image.svg'}
                          alt={u.full_name}
                          className="h-12 w-12 rounded-xl border bg-muted object-cover"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-bold">{u.full_name}</div>
                        <div className="text-xs text-muted-foreground">
                          @{u.username} {u.email ? `• ${u.email}` : ''}{' '}
                          <Badge variant="outline" className="ml-1 text-[10px]">
                            {u.auth_provider === 'google' ? 'Google' : 'Local'}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={isAdminRole(u.role) ? 'info' : 'warning'} className="capitalize">
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            u.status === 'ACTIVE' ? 'success' : u.status === 'PENDING' ? 'warning' : 'destructive'
                          }
                        >
                          {u.status === 'ACTIVE' ? 'AKTIF' : u.status === 'PENDING' ? 'PENDING' : 'DITOLAK'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isAdminRole(u.role) ? (
                          <span className="text-xs font-bold text-primary">Semua Menu ({u.role})</span>
                        ) : (u.allowed_menus || []).length === 0 ? (
                          <span className="text-xs text-destructive">Belum ada menu dicentang</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {u.allowed_menus.map((mid) => (
                              <Badge key={mid} variant="secondary" className="text-[10px]">
                                {MENU_OPTIONS.find((m) => m.id === mid)?.label || mid}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex flex-wrap justify-center gap-1.5">
                          {u.status === 'PENDING' ? (
                            <>
                              <Button size="sm" variant="success" onClick={() => openEditOrVerify(u, true)}>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Izinkan (Approve)
                              </Button>
                              <Button size="sm" variant="destructive" onClick={() => quickReject(u)}>
                                <UserX className="h-3.5 w-3.5" />
                                Tolak
                              </Button>
                            </>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => openEditOrVerify(u, false)}>
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit &amp; Foto
                            </Button>
                          )}
                          {currentUser?.id !== u.id && (
                            <>
                              <Button
                                size="sm"
                                variant={monitoredUser?.id === u.id ? 'destructive' : 'outline'}
                                onClick={() => setMonitoredUser(monitoredUser?.id === u.id ? null : u)}
                                title="Pantau tampilan hak akses menu user ini"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {monitoredUser?.id === u.id ? 'Stop Pantau' : 'Pantau'}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => deleteUser(u)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {!editingUser
                ? 'Tambah Pengguna Baru'
                : editingUser.status === 'PENDING'
                ? `Approval Akun Baru: ${editingUser.full_name}`
                : `Edit User & Foto: ${editingUser.full_name}`}
            </DialogTitle>
            <DialogDescription>
              Upload foto user bersifat opsional. Jika tidak diupload, foto otomatis menampilkan gambar No Image.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveUser} className="space-y-4">
            {/* Optional Photo Upload */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/30 p-3.5">
              <img
                src={avatarPreview || '/images/no-image.svg'}
                alt="Preview Foto User"
                className="h-20 w-20 rounded-2xl border bg-background object-cover"
              />
              <div className="space-y-2 flex-1 min-w-[200px]">
                <Label>Foto Profil User (Opsional)</Label>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                    <Camera className="h-4 w-4 text-primary" />
                    <span>Pilih Foto (.jpg / .png)</span>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarSelect}
                    />
                  </label>
                  {avatarPreview && (
                    <Button type="button" size="sm" variant="outline" onClick={handleClearAvatar}>
                      <X className="h-3.5 w-3.5" />
                      Gunakan No Image
                    </Button>
                  )}
                </div>
                {avatarNote ? (
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">{avatarNote}</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Mendukung foto ukuran besar — sistem otomatis mengompres foto sebelum diunggah.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Lengkap *</Label>
                <Input
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email (Opsional)</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            {!editingUser ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Username *</Label>
                  <Input
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Password (Min. 6 Karakter) *</Label>
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Reset Password Baru (Opsional)</Label>
                <Input
                  type="password"
                  placeholder="Kosongkan jika tidak ingin mengganti password"
                  value={form.new_password}
                  onChange={(e) => setForm({ ...form, new_password: e.target.value })}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Role Pengguna</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Status Verifikasi</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="ACTIVE">AKTIF (Disetujui)</option>
                  <option value="PENDING">PENDING</option>
                  <option value="REJECTED">DITOLAK</option>
                </select>
              </div>
            </div>

            {!isAdminRole(form.role) ? (
              <div className="rounded-xl border bg-muted/30 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide">
                    Hak Akses Menu ({form.role})
                  </span>
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" variant="outline" onClick={() => setPresetMenus('all')}>
                      Pilih Semua
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setPresetMenus('pegawai')}>
                      Standar
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setPresetMenus('none')}>
                      Kosongkan
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MENU_OPTIONS.map((opt) => {
                    const checked = form.allowed_menus.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-xs font-semibold transition ${
                          checked ? 'border-primary bg-primary/10 text-primary' : 'bg-background'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMenu(opt.id)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-700 dark:text-sky-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Role {form.role} otomatis memiliki akses penuh ke seluruh menu.</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={compressingAvatar}>
                {compressingAvatar
                  ? 'Mengompres Foto...'
                  : editingUser?.status === 'PENDING'
                  ? form.status === 'ACTIVE'
                    ? 'Setujui & Izinkan Akun'
                    : form.status === 'REJECTED'
                    ? 'Tolak Pengajuan Akun'
                    : 'Simpan Status Pending'
                  : 'Simpan Perubahan'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
