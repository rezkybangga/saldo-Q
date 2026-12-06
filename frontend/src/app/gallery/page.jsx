'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Edit3, MapPin, Plus, Trash2 } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function GalleryPage() {
  const [photos, setPhotos] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    work_date: todayISO(),
    location: '',
    contact_id: '',
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [gList, cList] = await Promise.all([
        apiFetch(`/api/gallery?q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
      ]);
      setPhotos(gList || []);
      setContacts(cList || []);
    } catch {
      // handled
    }
  }, [search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openUpload = () => {
    setEditingPhoto(null);
    setForm({ title: '', description: '', work_date: todayISO(), location: '', contact_id: '' });
    setFile(null);
    setPreview('');
    setShowUpload(true);
  };

  const openEdit = (p) => {
    setEditingPhoto(p);
    setForm({
      title: p.title,
      description: p.description,
      work_date: p.work_date,
      location: p.location || '',
      contact_id: p.contact_id ? String(p.contact_id) : '',
    });
    setPreview(p.file_path);
    setShowUpload(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      notifyAlert('error', 'Judul dan deskripsi foto wajib diisi.', 'Validasi Gallery');
      return;
    }

    if (editingPhoto) {
      try {
        await apiFetch(`/api/gallery/${editingPhoto.id}`, {
          method: 'PUT',
          body: {
            ...form,
            contact_id: form.contact_id ? Number(form.contact_id) : null,
          },
          notifySuccess: true,
          successTitle: 'Keterangan Diperbarui',
        });
        setShowUpload(false);
        await loadAll();
      } catch {
        // handled
      }
      return;
    }

    if (!file) {
      notifyAlert('error', 'Pilih file foto terlebih dahulu.', 'Validasi Gallery');
      return;
    }
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, String(v || '')));
    fd.append('photo', file);

    try {
      await apiFetch('/api/gallery', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: 'Foto Diunggah',
      });
      setShowUpload(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deletePhoto = async (p) => {
    if (!confirm(`Hapus foto "${p.title}"?`)) return;
    try {
      await apiFetch(`/api/gallery/${p.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Foto Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="gallery">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Gallery Bukti Pengerjaan</h1>
            <p className="text-sm text-muted-foreground">
              Dokumentasi foto lapangan, proyek pengiriman, dan pengerjaan lengkap dengan deskripsi.
            </p>
          </div>
          <Button size="sm" onClick={openUpload}>
            <Plus className="h-4 w-4" />
            Upload Foto
          </Button>
        </div>

        <Input
          className="max-w-sm"
          placeholder="Cari judul, lokasi, deskripsi..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {photos.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Belum ada foto bukti pengerjaan di Gallery.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p) => (
              <Card key={p.id} className="overflow-hidden">
                <img
                  src={p.file_path}
                  alt={p.title}
                  className="h-52 w-full cursor-pointer object-cover"
                  onClick={() => setLightbox(p)}
                />
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold leading-tight">{p.title}</h3>
                      <div className="text-xs text-muted-foreground">{formatDateID(p.work_date)}</div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(p)}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deletePhoto(p)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-3">{p.description}</p>
                  {(p.location || p.contact_name) && (
                    <div className="flex items-center gap-1 text-xs font-medium text-primary">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{[p.location, p.contact_name].filter(Boolean).join(' • ')}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showUpload} onOpenChange={setShowUpload}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPhoto ? 'Edit Keterangan Foto' : 'Upload Foto Pengerjaan'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Judul Foto *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tanggal</Label>
                <Input type="date" value={form.work_date} onChange={(e) => setForm({ ...form, work_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Relasi (Opsional)</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.contact_id}
                  onChange={(e) => setForm({ ...form, contact_id: e.target.value })}
                >
                  <option value="">-- Tanpa Relasi --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Lokasi</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Keterangan / Deskripsi *</Label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-input bg-background p-3 text-sm"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>
            {!editingPhoto && (
              <div className="space-y-2">
                <Label>Pilih File Foto *</Label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                  <Camera className="h-4 w-4 text-primary" />
                  <span>Pilih Gambar</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setFile(f);
                        setPreview(URL.createObjectURL(f));
                      }
                    }}
                  />
                </label>
              </div>
            )}
            {preview && <img src={preview} alt="Preview" className="max-h-40 rounded-xl border object-contain" />}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowUpload(false)}>Batal</Button>
              <Button type="submit">Simpan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(lightbox)} onOpenChange={() => setLightbox(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{lightbox?.title}</DialogTitle></DialogHeader>
          {lightbox && (
            <div className="space-y-3">
              <img src={lightbox.file_path} alt={lightbox.title} className="max-h-[65vh] w-full rounded-xl object-contain" />
              <p className="text-sm text-muted-foreground">{lightbox.description}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
