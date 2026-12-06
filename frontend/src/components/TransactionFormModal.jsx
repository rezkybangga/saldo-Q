'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, Video, X } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { captureVideoFrameAsReceipt, compressReceiptImage, todayISO } from '@/lib/format';
import { useApp } from './AppProvider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

export function TransactionFormModal({ open, onOpenChange, defaultType = 'INCOME', onSaved }) {
  const { triggerTxRefresh } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [txType, setTxType] = useState(defaultType);
  const [txDate, setTxDate] = useState(todayISO());
  const [debitAccountId, setDebitAccountId] = useState('');
  const [creditAccountId, setCreditAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [receiptImage, setReceiptImage] = useState('');

  // Camera capture state
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const galleryInputRef = useRef(null);

  const applyDefaults = (type, accList) => {
    if (!accList || accList.length === 0) return;
    const cashOrBank = accList.find((a) => a.code === '1102') || accList.find((a) => a.type === 'ASSET');
    const revenue = accList.find((a) => a.type === 'REVENUE');
    const expense = accList.find((a) => a.type === 'EXPENSE');
    const cash = accList.find((a) => a.code === '1101') || cashOrBank;

    if (type === 'INCOME') {
      setDebitAccountId(String(cashOrBank?.id || ''));
      setCreditAccountId(String(revenue?.id || ''));
    } else if (type === 'EXPENSE') {
      setDebitAccountId(String(expense?.id || ''));
      setCreditAccountId(String(cashOrBank?.id || ''));
    } else {
      setDebitAccountId(String(cashOrBank?.id || ''));
      setCreditAccountId(String(cash?.id || ''));
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setTxType(defaultType || 'INCOME');
    setTxDate(todayISO());
    setContactId('');
    setAmount('');
    setDescription('');
    setReference('');
    setReceiptImage('');

    (async () => {
      try {
        const [accData, contactData] = await Promise.all([
          apiFetch('/api/accounts', { notifyError: false }),
          apiFetch('/api/contacts', { notifyError: false }),
        ]);
        const list = accData || [];
        setAccounts(list);
        setContacts(contactData || []);
        applyDefaults(defaultType || 'INCOME', list);
      } catch {
        // ignore
      }
    })();

    return () => stopCamera();
  }, [open, defaultType]);

  const handleTypeChange = (nextType) => {
    setTxType(nextType);
    applyDefaults(nextType, accounts);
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
    if (!debitAccountId || !creditAccountId || numAmount <= 0 || !description.trim()) {
      notifyAlert('error', 'Akun debit, kredit, nominal (> 0), dan keterangan wajib diisi.', 'Validasi Transaksi');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: {
          tx_date: txDate,
          tx_type: txType,
          debit_account_id: Number(debitAccountId),
          credit_account_id: Number(creditAccountId),
          contact_id: contactId ? Number(contactId) : null,
          amount: numAmount,
          description: description.trim(),
          reference: reference.trim(),
          receipt_image: receiptImage,
        },
        notifySuccess: true,
        successTitle: 'Transaksi Tercatat',
      });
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
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Catat Transaksi &amp; Struk</DialogTitle>
          <DialogDescription>
            Pilih Pemasukan, Pengeluaran, atau Transfer kas dan lampirkan foto struk dari galeri atau kamera.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Tabs value={txType} onValueChange={handleTypeChange}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="INCOME">Pemasukan</TabsTrigger>
              <TabsTrigger value="EXPENSE">Pengeluaran</TabsTrigger>
              <TabsTrigger value="TRANSFER">Transfer</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tanggal</Label>
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Nominal (Rp)</Label>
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
              <Label>Akun Debit (Masuk)</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={debitAccountId}
                onChange={(e) => setDebitAccountId(e.target.value)}
              >
                <option value="">-- Pilih Akun Debit --</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Akun Kredit (Sumber)</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={creditAccountId}
                onChange={(e) => setCreditAccountId(e.target.value)}
              >
                <option value="">-- Pilih Akun Kredit --</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Relasi (Opsional)</Label>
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
            <div className="space-y-1.5">
              <Label>Referensi / No. Nota</Label>
              <Input
                placeholder="Contoh: INV-202612-0001"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Keterangan Transaksi</Label>
            <Input
              placeholder="Contoh: Penjualan koral 2-3 ke PT Karya Mandiri"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {/* Upload / Camera Struk */}
          <div className="rounded-xl border border-dashed bg-muted/30 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-foreground">Foto Struk / Bukti Bayar (Kompresi Otomatis)</Label>
              <div className="flex items-center gap-2">
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  Galeri Device
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={cameraActive ? stopCamera : startCamera}
                >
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
                <img
                  src={receiptImage}
                  alt="Preview Struk"
                  className="max-h-40 rounded-xl border object-contain"
                />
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
              {submitting ? 'Menyimpan...' : 'Simpan Transaksi'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
