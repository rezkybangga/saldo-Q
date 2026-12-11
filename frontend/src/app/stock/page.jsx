'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  Camera,
  Edit3,
  FileSpreadsheet,
  ImageIcon,
  Plus,
  Ruler,
  Scale,
  Trash2,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatNumberID, formatRupiah, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function StockPage() {
  const [tab, setTab] = useState('items');
  const [items, setItems] = useState([]);
  const [units, setUnits] = useState([]);
  const [movements, setMovements] = useState([]);
  const [search, setSearch] = useState('');
  const [mvFilterType, setMvFilterType] = useState('');

  // Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState({
    item_code: '',
    name: '',
    category: 'Hasil Stone Crusher',
    unit_name: 'Ton',
    current_stock: 0,
    default_price: 0,
    notes: '',
  });

  // Unit Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [unitForm, setUnitForm] = useState({ name: '', symbol: '' });

  // Movement / Weighbridge Modal
  const [mvModalOpen, setMvModalOpen] = useState(false);
  const [mvForm, setMvForm] = useState({
    stock_item_id: '',
    movement_type: 'IN',
    movement_date: todayISO(),
    quantity: '',
    unit_name: 'Ton',
    source_type: 'CRUSHER',
    weighbridge_factory: '',
    weigh_ticket_number: '',
    gross_weight: '',
    tare_weight: '',
    net_weight: '',
    reference: '',
    notes: '',
  });
  const [weighFile, setWeighFile] = useState(null);
  const [weighPreview, setWeighPreview] = useState('');
  const [photoPreview, setPhotoPreview] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [uData, iData, mData] = await Promise.all([
        apiFetch('/api/stock/units'),
        apiFetch(`/api/stock/items?q=${encodeURIComponent(search)}`),
        apiFetch(`/api/stock/movements?movement_type=${encodeURIComponent(mvFilterType)}&q=${encodeURIComponent(search)}`),
      ]);
      setUnits(uData || []);
      setItems(iData || []);
      setMovements(mData || []);
    } catch {
      // handled
    }
  }, [search, mvFilterType]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openNewItem = () => {
    setEditingItem(null);
    setItemForm({
      item_code: '',
      name: '',
      category: 'Hasil Stone Crusher',
      unit_name: units[0]?.name || 'Ton',
      current_stock: 0,
      default_price: 0,
      notes: '',
    });
    setItemModalOpen(true);
  };

  const openEditItem = (it) => {
    setEditingItem(it);
    setItemForm({
      item_code: it.item_code,
      name: it.name,
      category: it.category,
      unit_name: it.unit_name,
      current_stock: it.current_stock,
      default_price: it.default_price,
      notes: it.notes || '',
    });
    setItemModalOpen(true);
  };

  const saveItem = async (e) => {
    e.preventDefault();
    if (!itemForm.name.trim()) {
      notifyAlert('error', 'Nama barang stok wajib diisi.', 'Validasi Stok');
      return;
    }
    try {
      const payload = {
        ...itemForm,
        current_stock: Number(itemForm.current_stock || 0),
        default_price: Number(itemForm.default_price || 0),
      };
      if (editingItem) {
        await apiFetch(`/api/stock/items/${editingItem.id}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Stok Diperbarui',
        });
      } else {
        await apiFetch('/api/stock/items', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'Barang Stok Ditambahkan',
        });
      }
      setItemModalOpen(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteItem = async (it) => {
    if (!confirm(`Hapus barang stok "${it.name}" beserta riwayat mutasinya?`)) return;
    try {
      await apiFetch(`/api/stock/items/${it.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Barang Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const saveUnit = async (e) => {
    e.preventDefault();
    if (!unitForm.name.trim()) {
      notifyAlert('error', 'Nama satuan wajib diisi.', 'Validasi Satuan');
      return;
    }
    try {
      await apiFetch('/api/stock/units', {
        method: 'POST',
        body: unitForm,
        notifySuccess: true,
        successTitle: 'Satuan Ditambahkan',
      });
      setUnitForm({ name: '', symbol: '' });
      setUnitModalOpen(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteUnit = async (u) => {
    if (!confirm(`Hapus satuan "${u.name}"?`)) return;
    try {
      await apiFetch(`/api/stock/units/${u.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Satuan Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const openMovementModal = (type = 'IN', item = null) => {
    const selected = item || items[0] || null;
    setMvForm({
      stock_item_id: selected ? String(selected.id) : '',
      movement_type: type,
      movement_date: todayISO(),
      quantity: '',
      unit_name: selected?.unit_name || 'Ton',
      source_type: type === 'IN' ? 'CRUSHER' : 'MANUAL',
      weighbridge_factory: '',
      weigh_ticket_number: '',
      gross_weight: '',
      tare_weight: '',
      net_weight: '',
      reference: '',
      notes: '',
    });
    setWeighFile(null);
    setWeighPreview('');
    setMvModalOpen(true);
  };

  const handleSelectMvItem = (itemId) => {
    const found = items.find((i) => String(i.id) === String(itemId));
    setMvForm((prev) => ({
      ...prev,
      stock_item_id: itemId,
      unit_name: found?.unit_name || prev.unit_name,
    }));
  };

  const handleWeightChange = (field, val) => {
    setMvForm((prev) => {
      const next = { ...prev, [field]: val };
      const gross = Number(field === 'gross_weight' ? val : next.gross_weight || 0);
      const tare = Number(field === 'tare_weight' ? val : next.tare_weight || 0);
      if (gross > 0 && gross >= tare) {
        const net = Number((gross - tare).toFixed(3));
        next.net_weight = String(net);
        next.quantity = String(net);
      }
      return next;
    });
  };

  const handleWeighPhotoChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setWeighFile(f);
    setWeighPreview(URL.createObjectURL(f));
  };

  const saveMovement = async (e) => {
    e.preventDefault();
    if (!mvForm.stock_item_id) {
      notifyAlert('error', 'Pilih barang stok terlebih dahulu.', 'Validasi Mutasi');
      return;
    }
    const qtyVal = Number(mvForm.quantity || mvForm.net_weight || 0);
    if (qtyVal <= 0) {
      notifyAlert('error', 'Jumlah stok / berat neto harus lebih dari 0.', 'Validasi Mutasi');
      return;
    }

    const fd = new FormData();
    fd.append('stock_item_id', mvForm.stock_item_id);
    fd.append('movement_type', mvForm.movement_type);
    fd.append('movement_date', mvForm.movement_date);
    fd.append('quantity', String(qtyVal));
    fd.append('unit_name', mvForm.unit_name || 'Ton');
    fd.append('source_type', mvForm.source_type);
    fd.append('weighbridge_factory', mvForm.weighbridge_factory);
    fd.append('weigh_ticket_number', mvForm.weigh_ticket_number);
    fd.append('gross_weight', String(Number(mvForm.gross_weight || 0)));
    fd.append('tare_weight', String(Number(mvForm.tare_weight || 0)));
    fd.append('net_weight', String(Number(mvForm.net_weight || qtyVal)));
    fd.append('reference', mvForm.reference);
    fd.append('notes', mvForm.notes);
    if (weighFile) {
      fd.append('weigh_photo', weighFile);
    }

    try {
      await apiFetch('/api/stock/movements', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: mvForm.movement_type === 'IN' ? 'Stok Masuk Tercatat' : 'Stok Keluar Tercatat',
      });
      setMvModalOpen(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteMovement = async (m) => {
    if (!confirm(`Hapus mutasi ${m.movement_number} dan kembalikan saldo stok?`)) return;
    try {
      await apiFetch(`/api/stock/movements/${m.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Mutasi Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const totalItems = items.length;
  const totalInCount = movements.filter((m) => m.movement_type === 'IN').length;
  const totalOutCount = movements.filter((m) => m.movement_type === 'OUT').length;

  return (
    <ProtectedPage menuId="stock">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Stok Barang &amp; Timbangan Crusher</h1>
            <p className="text-sm text-muted-foreground">
              Kelola stok koral hasil stone crusher, satuan manual (Ton, m3, dll), upload bukti foto timbangan pabrik, &amp; pengeluaran via Invoice.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setUnitModalOpen(true)}>
              <Ruler className="h-4 w-4" />
              + Satuan Manual
            </Button>
            <Button variant="success" size="sm" onClick={() => openMovementModal('IN')} disabled={items.length === 0}>
              <ArrowDownCircle className="h-4 w-4" />
              Stok Masuk / Timbang
            </Button>
            <Button variant="outline" size="sm" onClick={() => openMovementModal('OUT')} disabled={items.length === 0}>
              <ArrowUpCircle className="h-4 w-4" />
              Stok Keluar
            </Button>
            <Button size="sm" onClick={openNewItem}>
              <Plus className="h-4 w-4" />
              Tambah Barang
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="border-t-4 border-t-emerald-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Jenis Material / Koral</CardDescription>
              <CardTitle className="text-2xl font-extrabold tabular-nums">{totalItems} Item</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {units.length} satuan tersedia (termasuk satuan manual)
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-sky-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Mutasi Stok Masuk</CardDescription>
              <CardTitle className="text-2xl font-extrabold tabular-nums">{totalInCount} Transaksi</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Hasil Stone Crusher &amp; Timbangan Pabrik
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-amber-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Mutasi Stok Keluar</CardDescription>
              <CardTitle className="text-2xl font-extrabold tabular-nums">{totalOutCount} Transaksi</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Keluar otomatis via Invoice atau manual
            </CardContent>
          </Card>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="items">Daftar Stok Material ({items.length})</TabsTrigger>
            <TabsTrigger value="movements">Riwayat Masuk/Keluar &amp; Timbangan ({movements.length})</TabsTrigger>
            <TabsTrigger value="units">Satuan Barang ({units.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="items" className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Input
                    className="max-w-sm"
                    placeholder="Cari nama material koral, kode barang..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/documents?type=INVOICE">
                      <FileSpreadsheet className="h-4 w-4" />
                      Buka Menu Invoice
                    </Link>
                  </Button>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode &amp; Nama Barang</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead className="text-right">Stok Tersedia</TableHead>
                      <TableHead className="text-right">Harga Satuan Default</TableHead>
                      <TableHead className="text-center">Aksi Cepat</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
                          Belum ada data barang stok. Klik &ldquo;Tambah Barang&rdquo; untuk memulai (contoh: Koral Split 2-3).
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell>
                            <div className="font-bold">{it.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {it.item_code} {it.notes ? `• ${it.notes}` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{it.category}</Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                              {formatNumberID(it.current_stock)}
                            </span>{' '}
                            <span className="text-xs font-semibold text-muted-foreground">{it.unit_name}</span>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatRupiah(it.default_price)} / {it.unit_name}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => openMovementModal('IN', it)}
                              >
                                + Masuk / Timbang
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                asChild
                              >
                                <Link href={`/documents?type=INVOICE&stock_item_id=${it.id}`}>
                                  Keluar via Invoice
                                </Link>
                              </Button>
                              <Button size="icon" variant="ghost" onClick={() => openEditItem(it)} title="Edit">
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => deleteItem(it)}
                                title="Hapus"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="movements" className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="max-w-xs"
                    placeholder="Cari nomor mutasi, pabrik timbang..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <select
                    className="flex h-10 rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    value={mvFilterType}
                    onChange={(e) => setMvFilterType(e.target.value)}
                  >
                    <option value="">Semua Mutasi</option>
                    <option value="IN">Stok Masuk (IN)</option>
                    <option value="OUT">Stok Keluar (OUT)</option>
                  </select>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal &amp; Nomor</TableHead>
                      <TableHead>Barang</TableHead>
                      <TableHead>Jenis &amp; Sumber</TableHead>
                      <TableHead>Info Timbangan / Referensi</TableHead>
                      <TableHead className="text-right">Jumlah</TableHead>
                      <TableHead>Bukti Foto</TableHead>
                      <TableHead className="text-center">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                          Belum ada riwayat masuk/keluar stok.
                        </TableCell>
                      </TableRow>
                    ) : (
                      movements.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell>
                            <div className="font-bold text-xs">{m.movement_number}</div>
                            <div className="text-xs text-muted-foreground">{formatDateID(m.movement_date)}</div>
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold">{m.stock_item_name}</div>
                            <div className="text-xs text-muted-foreground">{m.stock_item_code}</div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={m.movement_type === 'IN' ? 'success' : 'destructive'}>
                                {m.movement_type === 'IN' ? 'MASUK' : 'KELUAR'}
                              </Badge>
                              <Badge variant="outline">{m.source_type}</Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {m.weighbridge_factory && (
                              <div className="font-semibold flex items-center gap-1">
                                <Scale className="h-3.5 w-3.5 text-primary" />
                                {m.weighbridge_factory}
                                {m.weigh_ticket_number ? ` (#${m.weigh_ticket_number})` : ''}
                              </div>
                            )}
                            {(m.gross_weight > 0 || m.tare_weight > 0) && (
                              <div className="text-muted-foreground tabular-nums">
                                Bruto: {m.gross_weight} • Tara: {m.tare_weight} • Neto: {m.net_weight}
                              </div>
                            )}
                            {m.document_number && (
                              <div className="font-semibold text-sky-600 dark:text-sky-400">
                                Invoice: {m.document_number}
                              </div>
                            )}
                            {m.notes && <div className="text-muted-foreground">{m.notes}</div>}
                          </TableCell>
                          <TableCell className="text-right font-extrabold tabular-nums whitespace-nowrap">
                            <span className={m.movement_type === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                              {m.movement_type === 'IN' ? '+' : '-'}
                              {formatNumberID(m.quantity)} {m.unit_name}
                            </span>
                          </TableCell>
                          <TableCell>
                            {m.weigh_photo ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPhotoPreview(m)}
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                Foto Timbang
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => deleteMovement(m)}
                              title="Hapus & revert stok"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="units">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Daftar Satuan Barang</CardTitle>
                  <CardDescription>Tambahkan nama satuan manual sesuai kebutuhan (Ton, m3, Rit, Dump, dll)</CardDescription>
                </div>
                <Button size="sm" onClick={() => setUnitModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Tambah Satuan Manual
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {units.map((u) => (
                    <div key={u.id} className="flex items-center justify-between rounded-xl border bg-muted/30 p-3">
                      <div>
                        <div className="font-bold">{u.name}</div>
                        <div className="text-xs text-muted-foreground">Simbol: {u.symbol || u.name}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {u.is_default ? (
                          <Badge variant="secondary">Bawaan</Badge>
                        ) : (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => deleteUnit(u)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal Tambah/Edit Barang Stok */}
      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit Barang Stok' : 'Tambah Barang Stok Baru'}</DialogTitle>
            <DialogDescription>Contoh: Koral Split 1-2, Koral 2-3, Abu Batu, Batu Belah hasil Stone Crusher.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveItem} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Barang / Material</Label>
                <Input
                  placeholder="Contoh: Koral Split 2-3"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Input
                  placeholder="Hasil Stone Crusher"
                  value={itemForm.category}
                  onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Satuan</Label>
                  <button
                    type="button"
                    className="text-[11px] font-bold text-primary hover:underline"
                    onClick={() => setUnitModalOpen(true)}
                  >
                    + Tambah Satuan
                  </button>
                </div>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={itemForm.unit_name}
                  onChange={(e) => setItemForm({ ...itemForm, unit_name: e.target.value })}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name} ({u.symbol || u.name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Harga Jual Default (Rp)</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  className="tabular-nums"
                  value={itemForm.default_price}
                  onChange={(e) => setItemForm({ ...itemForm, default_price: e.target.value })}
                />
              </div>
            </div>

            {!editingItem && (
              <div className="space-y-1.5">
                <Label>Stok Awal (Opsional)</Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  className="tabular-nums"
                  value={itemForm.current_stock}
                  onChange={(e) => setItemForm({ ...itemForm, current_stock: e.target.value })}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Catatan / Spesifikasi</Label>
              <Input
                placeholder="Contoh: Hasil pecahan mesin crusher utama"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setItemModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan Barang</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Tambah Satuan Manual */}
      <Dialog open={unitModalOpen} onOpenChange={setUnitModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Nama Satuan Manual</DialogTitle>
            <DialogDescription>Tambahkan satuan khusus sesuai operasional usaha Anda.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveUnit} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Nama Satuan</Label>
              <Input
                placeholder="Contoh: Tonase, Dump Truk, Ret, Kubik"
                value={unitForm.name}
                onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Simbol / Singkatan (Opsional)</Label>
              <Input
                placeholder="Contoh: Ton, Dump, Rit, m3"
                value={unitForm.symbol}
                onChange={(e) => setUnitForm({ ...unitForm, symbol: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setUnitModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan Satuan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Stok Masuk / Keluar + Upload Bukti Foto Timbangan Pabrik */}
      <Dialog open={mvModalOpen} onOpenChange={setMvModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mvForm.movement_type === 'IN' ? 'Catat Stok Masuk (Crusher / Timbangan Pabrik)' : 'Catat Stok Keluar Manual'}
            </DialogTitle>
            <DialogDescription>
              Input jumlah stok atau hasil timbangan pabrik beserta upload bukti foto struk timbangan.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveMovement} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Barang / Material</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={mvForm.stock_item_id}
                  onChange={(e) => handleSelectMvItem(e.target.value)}
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} (Saldo: {formatNumberID(it.current_stock)} {it.unit_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal</Label>
                <Input
                  type="date"
                  value={mvForm.movement_date}
                  onChange={(e) => setMvForm({ ...mvForm, movement_date: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Jenis Mutasi</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={mvForm.movement_type}
                  onChange={(e) => setMvForm({ ...mvForm, movement_type: e.target.value })}
                >
                  <option value="IN">Stok Masuk (IN)</option>
                  <option value="OUT">Stok Keluar (OUT)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Sumber</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={mvForm.source_type}
                  onChange={(e) => setMvForm({ ...mvForm, source_type: e.target.value })}
                >
                  <option value="CRUSHER">Hasil Mesin Stone Crusher</option>
                  <option value="TIMBANGAN">Timbangan Pabrik Eksternal</option>
                  <option value="MANUAL">Penyesuaian Manual</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Satuan</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={mvForm.unit_name}
                  onChange={(e) => setMvForm({ ...mvForm, unit_name: e.target.value })}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Detail Timbangan Pabrik */}
            <div className="rounded-xl border bg-muted/30 p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
                <Scale className="h-4 w-4" />
                Data Timbangan Pabrik &amp; Bukti Foto (Opsional / Manual)
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nama Pabrik / Lokasi Alat Timbang</Label>
                  <Input
                    placeholder="Contoh: Timbangan PT Semen Nusantara"
                    value={mvForm.weighbridge_factory}
                    onChange={(e) => setMvForm({ ...mvForm, weighbridge_factory: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nomor Tiket / Slip Timbang</Label>
                  <Input
                    placeholder="Contoh: WB-00412"
                    value={mvForm.weigh_ticket_number}
                    onChange={(e) => setMvForm({ ...mvForm, weigh_ticket_number: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>Bruto / Gross</Label>
                  <Input
                    type="number"
                    step="any"
                    placeholder="0"
                    className="tabular-nums"
                    value={mvForm.gross_weight}
                    onChange={(e) => handleWeightChange('gross_weight', e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tara / Kosong</Label>
                  <Input
                    type="number"
                    step="any"
                    placeholder="0"
                    className="tabular-nums"
                    value={mvForm.tare_weight}
                    onChange={(e) => handleWeightChange('tare_weight', e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Neto</Label>
                  <Input
                    type="number"
                    step="any"
                    placeholder="0"
                    className="tabular-nums"
                    value={mvForm.net_weight}
                    onChange={(e) => setMvForm({ ...mvForm, net_weight: e.target.value, quantity: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Jumlah Total *</Label>
                  <Input
                    type="number"
                    step="any"
                    placeholder="0"
                    className="tabular-nums font-bold"
                    value={mvForm.quantity}
                    onChange={(e) => setMvForm({ ...mvForm, quantity: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Upload Bukti Foto Timbangan</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold hover:bg-accent">
                    <Camera className="h-4 w-4 text-primary" />
                    <span>Pilih Foto Bukti Timbangan</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleWeighPhotoChange} />
                  </label>
                  {weighPreview && (
                    <img src={weighPreview} alt="Preview Bukti Timbang" className="h-16 w-24 rounded-lg border object-cover" />
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Referensi / Nopol Truk</Label>
                <Input
                  placeholder="Contoh: B 9123 KJL / Shift Pagi"
                  value={mvForm.reference}
                  onChange={(e) => setMvForm({ ...mvForm, reference: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Keterangan</Label>
                <Input
                  placeholder="Catatan tambahan..."
                  value={mvForm.notes}
                  onChange={(e) => setMvForm({ ...mvForm, notes: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setMvModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan Catatan Stok</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lightbox Bukti Foto Timbangan */}
      <Dialog open={Boolean(photoPreview)} onOpenChange={() => setPhotoPreview(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Bukti Timbangan — {photoPreview?.movement_number}
            </DialogTitle>
            <DialogDescription>
              {photoPreview?.weighbridge_factory || 'Timbangan'} &bull; {photoPreview?.stock_item_name} ({formatNumberID(photoPreview?.quantity)} {photoPreview?.unit_name})
            </DialogDescription>
          </DialogHeader>
          {photoPreview?.weigh_photo && (
            <img
              src={photoPreview.weigh_photo}
              alt="Bukti Foto Timbangan"
              className="max-h-[70vh] w-full rounded-xl border object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
