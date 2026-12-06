'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Camera, Edit3, FileText, Package, Plus, Trash2, Truck } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatRupiah, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const CATEGORIES = ['Kendaraan', 'Elektronik & IT', 'Mesin & Peralatan', 'Properti / Tanah', 'Furnitur', 'Lainnya'];
const DOC_LABELS = ['STNK', 'BPKB', 'Foto NOPOL / Plat Nomor', 'Faktur / Nota Pembelian', 'Pajak / KIR', 'Sertifikat / Akta', 'Kartu Garansi', 'Foto Kelengkapan Lainnya'];

export default function AssetsPage() {
  const [assets, setAssets] = useState([]);
  const [filterCat, setFilterCat] = useState('');
  const [search, setSearch] = useState('');
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [zoomImg, setZoomImg] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    asset_code: '',
    name: '',
    category: 'Kendaraan',
    specifications: '',
    quantity: 1,
    unit_value: '',
    purchase_date: todayISO(),
    condition_status: 'Baik',
    location: '',
    completeness_notes: '',
    plate_number: '',
  });
  const [itemFile, setItemFile] = useState(null);
  const [itemPreview, setItemPreview] = useState('');
  const [plateFile, setPlateFile] = useState(null);
  const [platePreview, setPlatePreview] = useState('');

  // Quick attachment
  const [newDocLabel, setNewDocLabel] = useState('STNK');
  const [quickAttFile, setQuickAttFile] = useState(null);

  const loadAssets = useCallback(async () => {
    try {
      const data = await apiFetch(
        `/api/assets?category=${encodeURIComponent(filterCat)}&q=${encodeURIComponent(search)}`
      );
      const list = data || [];
      setAssets(list);
      setSelectedAsset((prev) => (prev ? list.find((a) => a.id === prev.id) || null : null));
    } catch {
      // handled
    }
  }, [filterCat, search]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      asset_code: '',
      name: '',
      category: 'Kendaraan',
      specifications: '',
      quantity: 1,
      unit_value: '',
      purchase_date: todayISO(),
      condition_status: 'Baik',
      location: '',
      completeness_notes: '',
      plate_number: '',
    });
    setItemFile(null);
    setItemPreview('');
    setPlateFile(null);
    setPlatePreview('');
    setShowModal(true);
  };

  const openEdit = (a) => {
    setEditingId(a.id);
    setForm({
      asset_code: a.asset_code,
      name: a.name,
      category: a.category,
      specifications: a.specifications || '',
      quantity: a.quantity || 1,
      unit_value: a.unit_value || 0,
      purchase_date: a.purchase_date || '',
      condition_status: a.condition_status || 'Baik',
      location: a.location || '',
      completeness_notes: a.completeness_notes || '',
      plate_number: a.plate_number || '',
    });
    setItemFile(null);
    setItemPreview(a.item_photo || '');
    setPlateFile(null);
    setPlatePreview(a.plate_photo || '');
    setShowModal(true);
  };

  const saveAsset = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notifyAlert('error', 'Nama aset wajib diisi.', 'Validasi Aset');
      return;
    }
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, String(v ?? '')));
    if (itemFile) fd.append('item_photo', itemFile);
    if (plateFile) fd.append('plate_photo', plateFile);

    try {
      if (editingId) {
        await apiFetch(`/api/assets/${editingId}`, {
          method: 'PUT',
          body: fd,
          isFormData: true,
          notifySuccess: true,
          successTitle: 'Aset Diperbarui',
        });
      } else {
        await apiFetch('/api/assets', {
          method: 'POST',
          body: fd,
          isFormData: true,
          notifySuccess: true,
          successTitle: 'Aset Disimpan',
        });
      }
      setShowModal(false);
      await loadAssets();
    } catch {
      // handled
    }
  };

  const deleteAsset = async (a) => {
    if (!confirm(`Hapus aset "${a.name}" (${a.asset_code})?`)) return;
    try {
      await apiFetch(`/api/assets/${a.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Aset Dihapus',
      });
      if (selectedAsset?.id === a.id) setSelectedAsset(null);
      await loadAssets();
    } catch {
      // handled
    }
  };

  const uploadQuickAttachment = async () => {
    if (!selectedAsset || !quickAttFile) {
      notifyAlert('error', 'Pilih foto surat/kelengkapan terlebih dahulu.', 'Lampiran');
      return;
    }
    const fd = new FormData();
    fd.append('doc_label', newDocLabel);
    fd.append('photo', quickAttFile);
    try {
      await apiFetch(`/api/assets/${selectedAsset.id}/attachments`, {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: 'Lampiran Ditambahkan',
      });
      setQuickAttFile(null);
      await loadAssets();
    } catch {
      // handled
    }
  };

  const deleteAttachment = async (attId) => {
    if (!confirm('Hapus lampiran surat ini?')) return;
    try {
      await apiFetch(`/api/assets/attachments/${attId}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Lampiran Dihapus',
      });
      await loadAssets();
    } catch {
      // handled
    }
  };

  const grandTotal = assets.reduce((s, a) => s + Number(a.total_value || 0), 0);

  return (
    <ProtectedPage menuId="assets">
      {selectedAsset ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => setSelectedAsset(null)}>
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </Button>
              <div>
                <h1 className="text-xl font-extrabold">{selectedAsset.name}</h1>
                <p className="text-xs text-muted-foreground">
                  {selectedAsset.asset_code} • {selectedAsset.category}
                  {selectedAsset.plate_number ? ` • NOPOL: ${selectedAsset.plate_number}` : ''}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => openEdit(selectedAsset)}>
                <Edit3 className="h-4 w-4" />
                Edit Aset
              </Button>
              <Button size="sm" variant="destructive" onClick={() => deleteAsset(selectedAsset)}>
                <Trash2 className="h-4 w-4" />
                Hapus
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Foto &amp; NOPOL</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <img
                  src={selectedAsset.item_photo || '/images/no-image.svg'}
                  alt={selectedAsset.name}
                  className="h-48 w-full cursor-pointer rounded-xl border object-cover"
                  onClick={() => selectedAsset.item_photo && setZoomImg(selectedAsset.item_photo)}
                />
                {selectedAsset.plate_number && (
                  <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
                    <div className="text-xs font-bold uppercase text-muted-foreground">Nomor Polisi (NOPOL)</div>
                    <div className="inline-block rounded-lg bg-slate-900 px-3 py-1 font-mono text-sm font-extrabold text-white">
                      {selectedAsset.plate_number}
                    </div>
                    {selectedAsset.plate_photo && (
                      <img
                        src={selectedAsset.plate_photo}
                        alt="Foto Plat"
                        className="h-28 w-full cursor-pointer rounded-lg border object-cover"
                        onClick={() => setZoomImg(selectedAsset.plate_photo)}
                      />
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Informasi &amp; Lampiran Surat</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
                  <div className="rounded-xl border p-3">
                    <div className="text-[11px] text-muted-foreground">Nilai Total</div>
                    <div className="font-extrabold text-primary tabular-nums">{formatRupiah(selectedAsset.total_value)}</div>
                  </div>
                  <div className="rounded-xl border p-3">
                    <div className="text-[11px] text-muted-foreground">Jumlah</div>
                    <div className="font-bold tabular-nums">{selectedAsset.quantity} Unit</div>
                  </div>
                  <div className="rounded-xl border p-3">
                    <div className="text-[11px] text-muted-foreground">Kondisi</div>
                    <div className="font-bold">{selectedAsset.condition_status}</div>
                  </div>
                  <div className="rounded-xl border p-3">
                    <div className="text-[11px] text-muted-foreground">Status Armada</div>
                    <Badge variant={selectedAsset.dispatch_status === 'DELIVERING' ? 'warning' : 'success'}>
                      {selectedAsset.dispatch_status || 'STANDBY'}
                    </Badge>
                  </div>
                </div>

                {selectedAsset.specifications && (
                  <div className="rounded-xl border bg-muted/30 p-3 text-sm">
                    <div className="text-xs font-bold uppercase text-muted-foreground">Spesifikasi</div>
                    <p className="mt-1 whitespace-pre-line">{selectedAsset.specifications}</p>
                  </div>
                )}

                <div className="rounded-xl border p-3.5 space-y-3">
                  <div className="text-sm font-bold flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    Lampiran Surat Kelengkapan ({selectedAsset.attachments?.length || 0})
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="flex h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                      value={newDocLabel}
                      onChange={(e) => setNewDocLabel(e.target.value)}
                    >
                      {DOC_LABELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                    <Input
                      type="file"
                      accept="image/*"
                      className="max-w-xs h-9 text-xs"
                      onChange={(e) => setQuickAttFile(e.target.files?.[0] || null)}
                    />
                    <Button size="sm" onClick={uploadQuickAttachment}>
                      + Upload Surat
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {(selectedAsset.attachments || []).map((att) => (
                      <div key={att.id} className="rounded-xl border overflow-hidden bg-muted/20">
                        <img
                          src={att.file_path}
                          alt={att.doc_label}
                          className="h-28 w-full cursor-pointer object-cover"
                          onClick={() => setZoomImg(att.file_path)}
                        />
                        <div className="flex items-center justify-between p-2 text-xs">
                          <span className="font-semibold truncate">{att.doc_label}</span>
                          <button
                            type="button"
                            className="text-destructive hover:underline"
                            onClick={() => deleteAttachment(att.id)}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">Aset Perusahaan &amp; Truk</h1>
              <p className="text-sm text-muted-foreground">
                Inventaris truk (lengkap dengan NOPOL &amp; foto plat), mesin crusher, peralatan, dan surat kelengkapan.
              </p>
            </div>
            <Button size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Tambah Aset
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="border-t-4 border-t-primary">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase">Total Nilai Aset</CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">{formatRupiah(grandTotal)}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">{assets.length} item terdaftar</CardContent>
            </Card>
            <Card className="border-t-4 border-t-sky-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase">Kendaraan / Truk</CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">
                  {assets.filter((a) => a.category === 'Kendaraan' || a.plate_number).length} Unit
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">Terhubung ke Monitoring Armada</CardContent>
            </Card>
            <Card className="border-t-4 border-t-amber-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase">Sedang Mengirim</CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">
                  {assets.filter((a) => a.dispatch_status === 'DELIVERING').length} Unit
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">Status live dari Armada Truk</CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={filterCat || 'ALL'} onValueChange={(v) => setFilterCat(v === 'ALL' ? '' : v)}>
              <TabsList>
                <TabsTrigger value="ALL">Semua</TabsTrigger>
                {CATEGORIES.map((c) => (
                  <TabsTrigger key={c} value={c}>{c}</TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Input
              className="max-w-xs"
              placeholder="Cari nama aset, kode, NOPOL..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {assets.map((a) => (
              <Card key={a.id} className="overflow-hidden transition hover:border-primary/50 hover:shadow-md">
                <div className="relative h-44 w-full bg-muted cursor-pointer" onClick={() => setSelectedAsset(a)}>
                  <img
                    src={a.item_photo || '/images/no-image.svg'}
                    alt={a.name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <Badge variant="secondary">{a.category}</Badge>
                    {a.plate_number && (
                      <span className="rounded-md bg-slate-900/90 px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                        {a.plate_number}
                      </span>
                    )}
                  </div>
                  {(a.category === 'Kendaraan' || a.plate_number) && (
                    <div className="absolute right-3 top-3">
                      <Badge variant={a.dispatch_status === 'DELIVERING' ? 'warning' : 'success'}>
                        {a.dispatch_status === 'DELIVERING' ? 'MENGIRIM' : 'STANDBY'}
                      </Badge>
                    </div>
                  )}
                </div>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold leading-tight cursor-pointer hover:text-primary" onClick={() => setSelectedAsset(a)}>
                        {a.name}
                      </h3>
                      <div className="text-xs text-muted-foreground">
                        {a.asset_code} • {formatDateID(a.purchase_date)}
                      </div>
                    </div>
                    <Badge variant="outline">{a.condition_status}</Badge>
                  </div>
                  <div className="text-lg font-extrabold text-primary tabular-nums">{formatRupiah(a.total_value)}</div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-muted-foreground">{a.attachments?.length || 0} lampiran surat</span>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setSelectedAsset(a)}>Detail</Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(a)}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteAsset(a)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Aset Perusahaan' : 'Tambah Aset Perusahaan'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveAsset} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Aset / Truk *</Label>
                <Input
                  placeholder="Contoh: Dump Truk Hino Dutro"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Nomor Polisi (NOPOL)</Label>
                <Input
                  placeholder="B 9123 KJL"
                  value={form.plate_number}
                  onChange={(e) => setForm({ ...form, plate_number: e.target.value.toUpperCase() })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jumlah</Label>
                <Input
                  type="number"
                  min="1"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nilai Satuan (Rp)</Label>
                <Input
                  type="number"
                  min="0"
                  className="tabular-nums"
                  value={form.unit_value}
                  onChange={(e) => setForm({ ...form, unit_value: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tanggal Beli</Label>
                <Input
                  type="date"
                  value={form.purchase_date}
                  onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kondisi</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.condition_status}
                  onChange={(e) => setForm({ ...form, condition_status: e.target.value })}
                >
                  <option value="Baik">Baik</option>
                  <option value="Perlu Perawatan">Perlu Perawatan</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Lokasi</Label>
                <Input
                  placeholder="Kantor / Pool"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Spesifikasi</Label>
              <Input
                value={form.specifications}
                onChange={(e) => setForm({ ...form, specifications: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-3 space-y-2">
                <Label>Foto Unit Aset</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setItemFile(f);
                      setItemPreview(URL.createObjectURL(f));
                    }
                  }}
                />
                {itemPreview && <img src={itemPreview} alt="Preview" className="h-24 w-full rounded-lg object-cover" />}
              </div>
              <div className="rounded-xl border p-3 space-y-2">
                <Label>Foto Plat NOPOL (Opsional)</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setPlateFile(f);
                      setPlatePreview(URL.createObjectURL(f));
                    }
                  }}
                />
                {platePreview && <img src={platePreview} alt="Preview Plat" className="h-24 w-full rounded-lg object-cover" />}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Batal</Button>
              <Button type="submit">Simpan Aset</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(zoomImg)} onOpenChange={() => setZoomImg(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Pratinjau Foto Aset</DialogTitle></DialogHeader>
          {zoomImg && <img src={zoomImg} alt="Zoom" className="max-h-[75vh] w-full rounded-xl object-contain" />}
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
