'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, Video, X } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { captureVideoFrameAsReceipt, compressReceiptImage, todayISO } from '@/lib/format';
import { useApp } from './AppProvider';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

const TAX_CATEGORY_OPTIONS = [
  { value: 'UMKM_FINAL', label: 'Omzet Usaha (PPh Final 0,5% UMKM)' },
  { value: 'PPH21', label: 'Gaji, Upah & Ongkos Angkut (PPh 21)' },
  { value: 'PPH23', label: 'Jasa Perbaikan & Pemasangan (PPh 23)' },
  { value: 'OPERASIONAL_MATERIAL', label: 'BBM Solar, Oli & Sparepart/Material' },
  { value: 'OPERASIONAL', label: 'Biaya Operasional Umum & Listrik' },
  { value: 'NON_OBJEK', label: 'Saldo Awal / Non-Objek Pajak' },
];

function parseNumericID(str) {
  if (!str) return 0;
  const cleaned = String(str)
    .replace(/Rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function TransactionFormModal({
  open,
  onOpenChange,
  defaultType = 'INCOME',
  defaultMonth = '',
  editTx = null,
  onSaved,
}) {
  const { triggerTxRefresh } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [txType, setTxType] = useState(defaultType === 'TRANSFER' ? 'INCOME' : defaultType);
  const [txDate, setTxDate] = useState(todayISO());
  const [debitAccountId, setDebitAccountId] = useState('');
  const [creditAccountId, setCreditAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [unitPriceText, setUnitPriceText] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [taxCategory, setTaxCategory] = useState('UMKM_FINAL');
  const [reference, setReference] = useState('');
  const [receiptImage, setReceiptImage] = useState('');

  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const galleryInputRef = useRef(null);

  const applyDefaults = (type, accList) => {
    if (!accList || accList.length === 0) return;
    const cashOrBank = accList.find((a) => a.code === '1102') || accList.find((a) => a.type === 'ASSET');
    const revenue = accList.find((a) => a.type === 'REVENUE');
    const expense = accList.find((a) => a.type === 'EXPENSE');
    const equity = accList.find((a) => a.code === '3101') || accList.find((a) => a.type === 'EQUITY');

    if (type === 'OPENING_BALANCE') {
      setDebitAccountId(String(cashOrBank?.id || ''));
      setCreditAccountId(String(equity?.id || ''));
      setTaxCategory('NON_OBJEK');
    } else if (type === 'INCOME') {
      setDebitAccountId(String(cashOrBank?.id || ''));
      setCreditAccountId(String(revenue?.id || ''));
      setTaxCategory('UMKM_FINAL');
    } else {
      setDebitAccountId(String(expense?.id || ''));
      setCreditAccountId(String(cashOrBank?.id || ''));
      setTaxCategory('OPERASIONAL');
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    const safeDefault = defaultType === 'TRANSFER' ? 'INCOME' : defaultType || 'INCOME';
    if (editTx) {
      setTxType(editTx.tx_type === 'TRANSFER' ? 'EXPENSE' : editTx.tx_type);
      setTxDate(editTx.tx_date || todayISO());
      setDebitAccountId(String(editTx.debit_account_id || ''));
      setCreditAccountId(String(editTx.credit_account_id || ''));
      setContactId(editTx.contact_id ? String(editTx.contact_id) : '');
      setQtyText(editTx.qty_text || '');
      setUnitPriceText(editTx.unit_price_text || '');
      setAmount(String(editTx.amount || ''));
      setDescription(editTx.description || '');
      setTaxCategory(editTx.tax_category || (editTx.tx_type === 'INCOME' ? 'UMKM_FINAL' : 'OPERASIONAL'));
      setReference(editTx.reference || '');
      setReceiptImage(editTx.receipt_image || '');
    } else {
      setTxType(safeDefault);
      setTxDate(defaultMonth ? `${defaultMonth}-01` : todayISO());
      setContactId('');
      setQtyText('');
      setUnitPriceText('');
      setAmount('');
      setDescription(safeDefault === 'OPENING_BALANCE' ? 'SALDO' : '');
      setReference('');
      setReceiptImage('');
    }

    (async () => {
      try {
        const [accData, contactData] = await Promise.all([
          apiFetch('/api/accounts', { notifyError: false }),
          apiFetch('/api/contacts', { notifyError: false }),
        ]);
        const list = accData || [];
        setAccounts(list);
        setContacts(contactData || []);
        if (!editTx) {
          applyDefaults(safeDefault, list);
        }
      } catch {
        // ignore
      }
    })();

    return () => stopCamera();
  }, [open, defaultType, defaultMonth, editTx]);

  const handleTypeChange = (nextType) => {
    setTxType(nextType);
    if (!editTx) {
      applyDefaults(nextType, accounts);
      if (nextType === 'OPENING_BALANCE' && !description) {
        setDescription('SALDO');
      }
    }
  };

  const handleQtyOrUnitChange = (nextQty, nextUnit) => {
    setQtyText(nextQty);
    setUnitPriceText(nextUnit);
    const q = parseNumericID(nextQty);
    const u = parseNumericID(nextUnit);
    if (q > 0 && u > 0) {
      setAmount(String(Math.round(q * u)));
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file, 1280, 0.78);
      setReceiptImage(compressed);
    } catch {
      notifyAlert('error', 'Gagal memproses foto struk.', 'Upload Struk');
    }
  };

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        notifyAlert('error', 'Browser tidak mendukung akses kamera langsung.', 'Kamera');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      notifyAlert('error', 'Izin kamera ditolak atau kamera tidak ditemukan.', 'Kamera');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameAsReceipt(videoRef.current, 1280, 0.82);
    if (dataUrl) {
      setReceiptImage(dataUrl);
      stopCamera();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (numAmount <= 0 || !description.trim() || !txDate) {
      notifyAlert('error', 'Tanggal, keterangan, dan nominal (> 0) wajib diisi.', 'Validasi Transaksi');
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        tx_date: txDate,
        tx_type: txType,
        debit_account_id: Number(debitAccountId || 0),
        credit_account_id: Number(creditAccountId || 0),
        contact_id: contactId ? Number(contactId) : null,
        amount: numAmount,
        description: description.trim(),
        qty_text: qtyText.trim(),
        unit_price_text: unitPriceText.trim(),
        tax_category: taxCategory,
        reference: reference.trim(),
        receipt_image: receiptImage,
      };
      if (editTx) {
        await apiFetch(`/api/transactions/${editTx.id}`, {
          method: 'PUT',
          body,
          notifySuccess: true,
          successTitle: 'Transaksi Diperbarui',
        });
      } else {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body,
          notifySuccess: true,
          successTitle: 'Transaksi Tercatat',
        });
      }
      triggerTxRefresh();
      onSaved?.();
      onOpenChange(false);
    } catch {
      // handled
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editTx ? `Edit Transaksi (${editTx.tx_number})` : 'Catat Buku Kas & Pajak'}</DialogTitle>
          <DialogDescription>
            Hanya tersedia Saldo Awal, Pemasukan, dan Pengeluaran (format QTY, Satuan, Keterangan &amp; Kategori Pajak).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Tabs value={txType} onValueChange={handleTypeChange}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="INCOME">Pemasukan</TabsTrigger>
              <TabsTrigger value="EXPENSE">Pengeluaran</TabsTrigger>
              <TabsTrigger value="OPENING_BALANCE">Saldo Awal</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tanggal *</Label>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Keterangan *</Label>
              <Input
                placeholder="Contoh: PT.MAJERS SRIWIJAYA MIX / Solar / Grogol - Aril"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>QTY (Opsional)</Label>
              <Input
                placeholder="Contoh: 108,27 atau 40"
                value={qtyText}
                onChange={(e) => handleQtyOrUnitChange(e.target.value, unitPriceText)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Satuan / Harga Satuan</Label>
              <Input
                placeholder="Contoh: Rp400.000 atau Rp7.500"
                value={unitPriceText}
                onChange={(e) => handleQtyOrUnitChange(qtyText, e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>
                {txType === 'INCOME'
                  ? 'Pemasukan (Rp) *'
                  : txType === 'OPENING_BALANCE'
                  ? 'Saldo Awal (Rp) *'
                  : 'Pengeluaran (Rp) *'}
              </Label>
              <Input
                type="number"
                min="1"
                step="any"
                placeholder="0"
                className="tabular-nums font-bold"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Kategori Pajak (Laporan Bulanan)</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={taxCategory}
                onChange={(e) => setTaxCategory(e.target.value)}
              >
                {TAX_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Relasi / Pelanggan (Opsional)</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
              >
                <option value="">-- Tanpa Relasi --</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category_name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Akun Debit</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                value={debitAccountId}
                onChange={(e) => setDebitAccountId(e.target.value)}
              >
                <option value="">-- Otomatis --</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Akun Kredit</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                value={creditAccountId}
                onChange={(e) => setCreditAccountId(e.target.value)}
              >
                <option value="">-- Otomatis --</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Referensi / No. Nota</Label>
              <Input
                placeholder="Contoh: INV-202608-001"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-dashed bg-muted/30 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-foreground">Foto Struk / Nota Pajak (Kompresi Otomatis)</Label>
              <div className="flex items-center gap-2">
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => galleryInputRef.current?.click()}>
                  <ImagePlus className="h-4 w-4" />
                  Galeri Device
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={cameraActive ? stopCamera : startCamera}>
                  <Camera className="h-4 w-4" />
                  {cameraActive ? 'Tutup Kamera' : 'Kamera Langsung'}
                </Button>
              </div>
            </div>

            {cameraActive && (
              <div className="space-y-2 rounded-xl border bg-black p-2">
                <video ref={videoRef} playsInline muted className="max-h-56 w-full rounded-lg object-cover" />
                <div className="flex justify-center gap-2">
                  <Button type="button" size="sm" onClick={handleCaptureFrame}>
                    <Video className="h-4 w-4" />
                    Ambil Foto Struk
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={stopCamera}>
                    <X className="h-4 w-4" />
                    Batal
                  </Button>
                </div>
              </div>
            )}

            {receiptImage && (
              <div className="relative inline-block">
                <img src={receiptImage} alt="Preview Struk" className="max-h-36 rounded-xl border object-contain" />
                <button
                  type="button"
                  onClick={() => setReceiptImage('')}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-white shadow"
                  title="Hapus struk"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Menyimpan...' : editTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
