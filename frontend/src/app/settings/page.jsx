'use client';

import React, { useEffect, useState } from 'react';
import { Camera, KeyRound, Save, X } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { compressImageFile, formatFileSize } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SettingsPage() {
  const { user, companySettings, setCompanySettings, loadSettings, refreshAuth } = useApp();
  const [form, setForm] = useState(companySettings);
  const [pwForm, setPwForm] = useState({ old_password: '', new_password: '' });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    setForm(companySettings);
  }, [companySettings]);

  const saveSettings = async (e) => {
    e.preventDefault();
    try {
      const updated = await apiFetch('/api/settings', {
        method: 'PUT',
        body: form,
        notifySuccess: true,
        successTitle: 'Pengaturan Disimpan',
      });
      if (updated) setCompanySettings(updated);
      await loadSettings();
    } catch {
      // handled
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password.length < 6) {
      notifyAlert('error', 'Password baru minimal 6 karakter.', 'Validasi Password');
      return;
    }
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: pwForm,
        notifySuccess: true,
        successTitle: 'Password Diperbarui',
      });
      setPwForm({ old_password: '', new_password: '' });
    } catch {
      // handled
    }
  };

  const handleAvatarUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadingAvatar(true);
    try {
      const res = await compressImageFile(f, { maxDim: 800, maxBytes: 350 * 1024 });
      if (!res) return;
      const fd = new FormData();
      fd.append('avatar', res.file);
      await apiFetch('/api/auth/avatar', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: res.wasCompressed
          ? `Foto Dikompres (${formatFileSize(res.originalSize)} → ${formatFileSize(res.compressedSize)})`
          : 'Foto Profil Diperbarui',
      });
      await refreshAuth();
    } catch (err) {
      if (err?.message && !err.message.includes('HTTP')) {
        notifyAlert('error', err.message, 'Upload Foto Profil');
      }
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    const fd = new FormData();
    fd.append('remove_avatar', '1');
    try {
      await apiFetch('/api/auth/avatar', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: 'Foto Profil Dihapus',
      });
      await refreshAuth();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="settings">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Pengaturan Usaha &amp; Akun</h1>
          <p className="text-sm text-muted-foreground">
            Atur profil perusahaan untuk kop surat Invoice/e-Surat, foto profil Anda, dan keamanan password.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Profil Usaha &amp; Kop Surat Resmi</CardTitle>
              <CardDescription>Informasi ini muncul otomatis di cetakan Invoice, Nota, Kwitansi, dan e-Surat</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveSettings} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Nama Perusahaan</Label>
                    <Input
                      value={form.company_name || ''}
                      onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tagline Usaha</Label>
                    <Input
                      value={form.tagline || ''}
                      onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Alamat Lengkap</Label>
                  <Input
                    value={form.address || ''}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Telepon</Label>
                    <Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Kota Kop Surat</Label>
                    <Input value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Nama Bank</Label>
                    <Input value={form.bank_name || ''} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>No. Rekening</Label>
                    <Input value={form.bank_account || ''} onChange={(e) => setForm({ ...form, bank_account: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Atas Nama Rekening</Label>
                    <Input value={form.bank_holder || ''} onChange={(e) => setForm({ ...form, bank_holder: e.target.value })} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Nama Pimpinan Default</Label>
                    <Input value={form.leader_name || ''} onChange={(e) => setForm({ ...form, leader_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Jabatan Pimpinan</Label>
                    <Input value={form.leader_title || ''} onChange={(e) => setForm({ ...form, leader_title: e.target.value })} />
                  </div>
                </div>

                <div className="pt-2">
                  <Button type="submit">
                    <Save className="h-4 w-4" />
                    Simpan Pengaturan Usaha
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Foto Profil Akun</CardTitle>
                <CardDescription>Opsional — menampilkan No Image jika belum diunggah</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-3">
                <img
                  src={user?.avatar_url || '/images/no-image.svg'}
                  alt={user?.full_name || 'User'}
                  className="h-24 w-24 rounded-2xl border object-cover"
                />
                <div className="flex flex-wrap justify-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                    <Camera className="h-4 w-4 text-primary" />
                    <span>{uploadingAvatar ? 'Mengompres & Unggah...' : 'Upload Foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  {user?.avatar_url && (
                    <Button size="sm" variant="outline" onClick={handleRemoveAvatar}>
                      <X className="h-3.5 w-3.5" />
                      Hapus
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ganti Password</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={changePassword} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Password Lama</Label>
                    <Input
                      type="password"
                      value={pwForm.old_password}
                      onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Password Baru</Label>
                    <Input
                      type="password"
                      value={pwForm.new_password}
                      onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                    />
                  </div>
                  <Button type="submit" variant="outline" className="w-full">
                    <KeyRound className="h-4 w-4" />
                    Perbarui Password
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </ProtectedPage>
  );
}
