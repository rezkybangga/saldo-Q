'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Plus, Printer, Trash2 } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatRupiah, terbilang, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function DocumentsPage() {
  const { companySettings } = useApp();
  const [documents, setDocuments] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [structuralMembers, setStructuralMembers] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [selectedSignerId, setSelectedSignerId] = useState('');

  const createEmptyForm = useCallback(
    (type = 'INVOICE', presetStock = null) => {
      const defSigner =
        structuralMembers.find((m) => m.position_type === 'DIREKTUR') || structuralMembers[0] || null;
      return {
        doc_type: type,
        doc_number: '',
        doc_date: todayISO(),
        due_date: '',
        contact_id: '',
        recipient_name: '',
        recipient_address: '',
        recipient_phone: '',
        status: 'TERKIRIM',
        subtotal: 0,
        discount: 0,
        tax_percent: type === 'INVOICE' ? 11 : 0,
        payment_method: 'Transfer Bank',
        purpose: '',
        notes: '',
        signed_by: defSigner ? defSigner.full_name : companySettings.leader_name || 'Administrator',
        signed_title: defSigner ? defSigner.position_title : companySettings.leader_title || 'Direktur',
        items: presetStock
          ? [
              {
                stock_item_id: String(presetStock.id),
                item_name: presetStock.name,
                qty: 1,
                unit: presetStock.unit_name || 'Ton',
                unit_price: presetStock.default_price || 0,
                description: '',
              },
            ]
          : [{ stock_item_id: '', item_name: '', qty: 1, unit: 'Ton', unit_price: 0, description: '' }],
      };
    },
    [structuralMembers, companySettings]
  );

  const [form, setForm] = useState(() => createEmptyForm('INVOICE'));

  const loadAll = useCallback(async () => {
    try {
      const [docsData, contactData, structData, stkData] = await Promise.all([
        apiFetch(`/api/documents?doc_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
        apiFetch('/api/structural?active_only=1'),
        apiFetch('/api/stock/items'),
      ]);
      setDocuments(docsData || []);
      setContacts(contactData || []);
      setStructuralMembers(structData || []);
      setStockItems(stkData || []);
    } catch {
      // handled
    }
  }, [filterType, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle ?stock_item_id= from /stock page "Keluar via Invoice"
  useEffect(() => {
    if (stockItems.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('stock_item_id');
    if (sid) {
      const found = stockItems.find((s) => String(s.id) === String(sid));
      if (found) {
        setEditingId(null);
        setForm(createEmptyForm('INVOICE', found));
        setShowForm(true);
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [stockItems, createEmptyForm]);

  const openNew = (type) => {
    setEditingId(null);
    const def = structuralMembers.find((m) => m.position_type === 'DIREKTUR') || structuralMembers[0];
    setSelectedSignerId(def ? String(def.id) : '');
    setForm(createEmptyForm(type));
    setShowForm(true);
  };

  const openEdit = (doc) => {
    setEditingId(doc.id);
    const matchedSigner = structuralMembers.find((m) => m.full_name === doc.signed_by);
    setSelectedSignerId(matchedSigner ? String(matchedSigner.id) : '');
    setForm({
      doc_type: doc.doc_type,
      doc_number: doc.doc_number,
      doc_date: doc.doc_date,
      due_date: doc.due_date || '',
      contact_id: doc.contact_id ? String(doc.contact_id) : '',
      recipient_name: doc.recipient_name,
      recipient_address: doc.recipient_address || '',
      recipient_phone: doc.recipient_phone || '',
      status: doc.status,
      subtotal: doc.subtotal,
      discount: doc.discount,
      tax_percent: doc.tax_percent,
      payment_method: doc.payment_method || 'Transfer Bank',
      purpose: doc.purpose || '',
      notes: doc.notes || '',
      signed_by: doc.signed_by || '',
      signed_title: doc.signed_title || matchedSigner?.position_title || companySettings.leader_title || 'Direktur',
      items:
        doc.items && doc.items.length
          ? doc.items.map((it) => ({
              ...it,
              stock_item_id: it.stock_item_id ? String(it.stock_item_id) : '',
            }))
          : [{ stock_item_id: '', item_name: '', qty: 1, unit: 'Ton', unit_price: 0, description: '' }],
    });
    setShowForm(true);
  };

  const pickContact = (cid) => {
    const c = contacts.find((x) => String(x.id) === String(cid));
    setForm((prev) => ({
      ...prev,
      contact_id: cid,
      recipient_name: c ? c.name : prev.recipient_name,
      recipient_address: c ? c.address : prev.recipient_address,
      recipient_phone: c ? c.phone : prev.recipient_phone,
    }));
  };

  const pickSigner = (sid) => {
    setSelectedSignerId(sid);
    const m = structuralMembers.find((x) => String(x.id) === String(sid));
    if (m) {
      setForm((prev) => ({ ...prev, signed_by: m.full_name, signed_title: m.position_title }));
    }
  };

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const handlePickStockForItem = (idx, stockId) => {
    const stk = stockItems.find((s) => String(s.id) === String(stockId));
    if (!stk) {
      updateItem(idx, { stock_item_id: '' });
      return;
    }
    updateItem(idx, {
      stock_item_id: String(stk.id),
      item_name: stk.name,
      unit: stk.unit_name || 'Ton',
      unit_price: stk.default_price || 0,
    });
  };

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { stock_item_id: '', item_name: '', qty: 1, unit: 'Ton', unit_price: 0, description: '' }],
    }));
  };

  const removeItem = (idx) => {
    if (form.items.length <= 1) return;
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const computedSubtotal =
    form.doc_type === 'KWITANSI' && !form.items.some((i) => i.item_name.trim())
      ? Number(form.subtotal || 0)
      : form.items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unit_price || 0), 0);
  const afterDisc = Math.max(0, computedSubtotal - Number(form.discount || 0));
  const taxAmt = afterDisc * (Number(form.tax_percent || 0) / 100);
  const computedTotal = afterDisc + taxAmt;

  const saveDocument = async (e) => {
    e.preventDefault();
    if (!form.recipient_name.trim()) {
      notifyAlert('error', 'Nama penerima / pelanggan wajib diisi.', 'Validasi Dokumen');
      return;
    }
    if (computedTotal <= 0) {
      notifyAlert('error', 'Total nominal dokumen harus lebih besar dari Rp 0.', 'Validasi Dokumen');
      return;
    }
    if (form.doc_type === 'KWITANSI' && !form.purpose.trim()) {
      notifyAlert('error', 'Keterangan "Untuk pembayaran" pada Kwitansi wajib diisi.', 'Validasi Kwitansi');
      return;
    }

    const cleanItems = form.items
      .filter((i) => i.item_name.trim() !== '')
      .map((i) => ({
        stock_item_id: i.stock_item_id ? Number(i.stock_item_id) : null,
        item_name: i.item_name.trim(),
        qty: Number(i.qty || 1),
        unit: i.unit || 'Ton',
        unit_price: Number(i.unit_price || 0),
        description: i.description || '',
      }));

    const payload = {
      ...form,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      subtotal: computedSubtotal,
      discount: Number(form.discount || 0),
      tax_percent: Number(form.tax_percent || 0),
      items: cleanItems,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/documents/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Dokumen Diperbarui',
        });
      } else {
        await apiFetch('/api/documents', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: `${form.doc_type} Dibuat`,
        });
      }
      setShowForm(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const markPaid = async (doc) => {
    const autoAcc = confirm(
      `Tandai ${doc.doc_type} ${doc.doc_number} sebagai LUNAS dan catat otomatis sebagai Pemasukan di Akuntansi?`
    );
    try {
      await apiFetch(`/api/documents/${doc.id}/mark-paid`, {
        method: 'POST',
        body: { record_accounting: autoAcc },
        notifySuccess: true,
        successTitle: 'Pembayaran Lunas',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteDoc = async (doc) => {
    if (!confirm(`Hapus ${doc.doc_type} ${doc.doc_number}?`)) return;
    try {
      await apiFetch(`/api/documents/${doc.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Dokumen Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="documents">
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Nota, Invoice &amp; Kwitansi</h1>
            <p className="text-sm text-muted-foreground">
              Buat tagihan profesional, keluarkan stok barang langsung via Invoice, terbilang otomatis, &amp; cetak PDF.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => openNew('NOTA')}>
              <Plus className="h-4 w-4" />
              Buat Nota
            </Button>
            <Button size="sm" onClick={() => openNew('INVOICE')}>
              <Plus className="h-4 w-4" />
              Buat Invoice
            </Button>
            <Button variant="success" size="sm" onClick={() => openNew('KWITANSI')}>
              <Plus className="h-4 w-4" />
              Buat Kwitansi
            </Button>
          </div>
        </div>

        <Tabs value={filterType || 'ALL'} onValueChange={(v) => setFilterType(v === 'ALL' ? '' : v)} className="no-print">
          <TabsList>
            <TabsTrigger value="ALL">Semua Dokumen</TabsTrigger>
            <TabsTrigger value="NOTA">Nota</TabsTrigger>
            <TabsTrigger value="INVOICE">Invoice</TabsTrigger>
            <TabsTrigger value="KWITANSI">Kwitansi</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card className="no-print">
          <CardContent className="p-4 space-y-4">
            <Input
              className="max-w-sm"
              placeholder="Cari nomor dokumen, penerima..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor &amp; Tanggal</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Penerima</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      Belum ada Nota, Invoice, atau Kwitansi.
                    </TableCell>
                  </TableRow>
                ) : (
                  documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <div className="font-bold">{doc.doc_number}</div>
                        <div className="text-xs text-muted-foreground">{formatDateID(doc.doc_date)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            doc.doc_type === 'INVOICE'
                              ? 'info'
                              : doc.doc_type === 'KWITANSI'
                              ? 'success'
                              : 'warning'
                          }
                        >
                          {doc.doc_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold">{doc.recipient_name}</div>
                        {doc.items?.some((x) => x.stock_item_id) && (
                          <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Terhubung ke Stok Barang
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={doc.status === 'LUNAS' ? 'success' : doc.status === 'BATAL' ? 'destructive' : 'secondary'}>
                          {doc.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                        {formatRupiah(doc.total)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex flex-wrap justify-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setPreviewDoc(doc)}>
                            <Printer className="h-3.5 w-3.5" />
                            Cetak
                          </Button>
                          {doc.status !== 'LUNAS' && (
                            <Button size="sm" variant="success" onClick={() => markPaid(doc)}>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Lunas
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" onClick={() => openEdit(doc)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => deleteDoc(doc)}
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

        {/* Printable Document Preview */}
        {previewDoc && (
          <Card className="print-only-area border-2 border-primary/30 bg-white text-slate-900">
            <CardContent className="p-6 space-y-5">
              <div className="no-print flex items-center justify-between border-b pb-3">
                <span className="text-sm font-bold text-slate-700">Pratinjau Cetak {previewDoc.doc_type}</span>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Cetak / Simpan PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPreviewDoc(null)}>
                    Tutup
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold">{companySettings.company_name}</h2>
                  <p className="text-xs text-slate-600">{companySettings.address}</p>
                  <p className="text-xs text-slate-600">
                    Telp: {companySettings.phone} • Email: {companySettings.email}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold tracking-wider text-emerald-700">{previewDoc.doc_type}</div>
                  <div className="font-mono text-sm font-bold">{previewDoc.doc_number}</div>
                  <div className="text-xs text-slate-600">Tanggal: {formatDateID(previewDoc.doc_date)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <div className="text-xs font-bold uppercase text-slate-500">Kepada Yth:</div>
                  <div className="font-bold">{previewDoc.recipient_name}</div>
                  <div className="text-xs text-slate-600">{previewDoc.recipient_address}</div>
                  <div className="text-xs text-slate-600">{previewDoc.recipient_phone}</div>
                </div>
                <div className="sm:text-right text-xs space-y-1">
                  <div>Status: <strong>{previewDoc.status}</strong></div>
                  <div>Metode Bayar: <strong>{previewDoc.payment_method}</strong></div>
                  {previewDoc.due_date && <div>Jatuh Tempo: <strong>{formatDateID(previewDoc.due_date)}</strong></div>}
                </div>
              </div>

              {previewDoc.doc_type === 'KWITANSI' ? (
                <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-2 text-sm">
                  <div>
                    <span className="text-slate-500">Telah diterima dari:</span>{' '}
                    <strong>{previewDoc.recipient_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Uang sejumlah:</span>{' '}
                    <strong className="italic text-emerald-800">{terbilang(previewDoc.total)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Untuk pembayaran:</span>{' '}
                    <strong>{previewDoc.purpose}</strong>
                  </div>
                  <div className="pt-2 text-xl font-extrabold tabular-nums">
                    Total: {formatRupiah(previewDoc.total)}
                  </div>
                </div>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-100 text-left text-xs uppercase">
                      <th className="p-2">Item / Material</th>
                      <th className="p-2 text-right">Qty</th>
                      <th className="p-2">Satuan</th>
                      <th className="p-2 text-right">Harga</th>
                      <th className="p-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(previewDoc.items || []).map((it, i) => (
                      <tr key={i} className="border-b border-slate-200">
                        <td className="p-2 font-medium">{it.item_name}</td>
                        <td className="p-2 text-right tabular-nums">{it.qty}</td>
                        <td className="p-2">{it.unit}</td>
                        <td className="p-2 text-right tabular-nums">{formatRupiah(it.unit_price)}</td>
                        <td className="p-2 text-right font-bold tabular-nums">{formatRupiah(it.total_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="flex flex-wrap items-end justify-between gap-4 pt-3">
                <div className="text-xs text-slate-600 max-w-sm">
                  <div>Pembayaran ke: {companySettings.bank_name} — {companySettings.bank_account} a.n. {companySettings.bank_holder}</div>
                  {previewDoc.notes && <div className="mt-1">Catatan: {previewDoc.notes}</div>}
                </div>
                <div className="text-right space-y-1 text-sm tabular-nums">
                  {previewDoc.doc_type !== 'KWITANSI' && (
                    <>
                      <div>Subtotal: <strong>{formatRupiah(previewDoc.subtotal)}</strong></div>
                      {previewDoc.discount > 0 && <div>Diskon: -{formatRupiah(previewDoc.discount)}</div>}
                      {previewDoc.tax_percent > 0 && (
                        <div>PPN ({previewDoc.tax_percent}%): {formatRupiah(previewDoc.tax_amount)}</div>
                      )}
                    </>
                  )}
                  <div className="text-lg font-extrabold text-emerald-700">
                    TOTAL: {formatRupiah(previewDoc.total)}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-6">
                <div className="text-center text-xs">
                  <div>{companySettings.city || 'Jakarta'}, {formatDateID(previewDoc.doc_date)}</div>
                  <div className="mt-14 font-bold underline">{previewDoc.signed_by}</div>
                  <div className="text-slate-600">{previewDoc.signed_title}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal Create / Edit Document */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editingId ? `Edit ${form.doc_type}` : `Buat ${form.doc_type} Baru`}</DialogTitle>
          </DialogHeader>

          <form onSubmit={saveDocument} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tanggal Dokumen</Label>
                <Input
                  type="date"
                  value={form.doc_date}
                  onChange={(e) => setForm({ ...form, doc_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jatuh Tempo (Opsional)</Label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Pilih Relasi Pelanggan</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.contact_id}
                  onChange={(e) => pickContact(e.target.value)}
                >
                  <option value="">-- Isi Manual --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Nama Penerima *</Label>
                <Input
                  value={form.recipient_name}
                  onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Telepon Penerima</Label>
                <Input
                  value={form.recipient_phone}
                  onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Metode Pembayaran</Label>
                <Input
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Alamat Penerima</Label>
              <Input
                value={form.recipient_address}
                onChange={(e) => setForm({ ...form, recipient_address: e.target.value })}
              />
            </div>

            {form.doc_type === 'KWITANSI' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Untuk Pembayaran *</Label>
                  <Input
                    placeholder="Contoh: Pembayaran Koral 2-3 sebanyak 20 Ton"
                    value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nominal Kwitansi (Rp)</Label>
                  <Input
                    type="number"
                    className="tabular-nums font-bold"
                    value={form.subtotal}
                    onChange={(e) => setForm({ ...form, subtotal: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Items Section (supports picking directly from Stock!) */}
            <div className="rounded-xl border bg-muted/20 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-foreground">Rincian Item / Pengeluaran Stok Barang</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                  + Tambah Baris
                </Button>
              </div>

              {form.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border bg-card p-2.5 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <Label className="text-[10px]">Ambil dari Stok (Opsional)</Label>
                    <select
                      className="flex h-9 w-full rounded-lg border border-input bg-background px-2 text-xs"
                      value={it.stock_item_id || ''}
                      onChange={(e) => handlePickStockForItem(idx, e.target.value)}
                    >
                      <option value="">-- Item Manual (Non-Stok) --</option>
                      {stockItems.map((s) => (
                        <option key={s.id} value={s.id}>
                          [STOK] {s.name} (Sisa: {s.current_stock} {s.unit_name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <Label className="text-[10px]">Nama Item</Label>
                    <Input
                      className="h-9 text-xs"
                      value={it.item_name}
                      onChange={(e) => updateItem(idx, { item_name: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-1 space-y-1">
                    <Label className="text-[10px]">Qty</Label>
                    <Input
                      type="number"
                      step="any"
                      className="h-9 text-xs tabular-nums"
                      value={it.qty}
                      onChange={(e) => updateItem(idx, { qty: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-1 space-y-1">
                    <Label className="text-[10px]">Satuan</Label>
                    <Input
                      className="h-9 text-xs"
                      value={it.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[10px]">Harga Satuan</Label>
                    <Input
                      type="number"
                      step="any"
                      className="h-9 text-xs tabular-nums"
                      value={it.unit_price}
                      onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 text-destructive"
                      onClick={() => removeItem(idx)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Diskon (Rp)</Label>
                <Input
                  type="number"
                  className="tabular-nums"
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>PPN (%)</Label>
                <Input
                  type="number"
                  className="tabular-nums"
                  value={form.tax_percent}
                  onChange={(e) => setForm({ ...form, tax_percent: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Penandatangan (TTD)</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={selectedSignerId}
                  onChange={(e) => pickSigner(e.target.value)}
                >
                  <option value="">-- Manual --</option>
                  {structuralMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.position_title})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Total Akhir</Label>
                <div className="flex h-10 items-center rounded-xl border bg-emerald-500/10 px-3 font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatRupiah(computedTotal)}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan {form.doc_type}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
