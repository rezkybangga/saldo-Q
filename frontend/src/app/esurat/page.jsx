'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Printer, Trash2 } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, todayISO } from '@/lib/format';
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

export default function ESuratPage() {
  const { companySettings } = useApp();
  const [letters, setLetters] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [structuralMembers, setStructuralMembers] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [previewLetter, setPreviewLetter] = useState(null);

  const [form, setForm] = useState({
    letter_type: 'SURAT_JALAN',
    letter_date: todayISO(),
    subject: '',
    contact_id: '',
    recipient_name: '',
    recipient_title: 'Pimpinan / Bagian Penerimaan',
    recipient_address: '',
    recipient_phone: '',
    sender_name: companySettings.leader_name || 'Administrator',
    sender_title: companySettings.leader_title || 'Direktur',
    attachment: '-',
    status: 'TERKIRIM',
    body_text: '',
    vehicle_plate: '',
    driver_name: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [lData, cData, sData] = await Promise.all([
        apiFetch(`/api/letters?letter_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
        apiFetch('/api/structural?active_only=1'),
      ]);
      setLetters(lData || []);
      setContacts(cData || []);
      setStructuralMembers(sData || []);
    } catch {
      // handled
    }
  }, [filterType, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openNew = (type) => {
    setEditingId(null);
    const signer = structuralMembers.find((m) => m.position_type === 'DIREKTUR') || structuralMembers[0];
    setForm({
      letter_type: type,
      letter_date: todayISO(),
      subject:
        type === 'SURAT_JALAN'
          ? 'Pengiriman Material / Barang'
          : type === 'SURAT_PENAWARAN'
          ? 'Penawaran Harga Material Koral & Jasa'
          : 'Perjanjian Kerjasama Operasional',
      contact_id: '',
      recipient_name: '',
      recipient_title: 'Pimpinan',
      recipient_address: '',
      recipient_phone: '',
      sender_name: signer?.full_name || companySettings.leader_name || 'Administrator',
      sender_title: signer?.position_title || companySettings.leader_title || 'Direktur',
      attachment: '-',
      status: 'TERKIRIM',
      body_text: '',
      vehicle_plate: '',
      driver_name: '',
    });
    setShowForm(true);
  };

  const openEdit = (l) => {
    setEditingId(l.id);
    let extra = {};
    try {
      extra = JSON.parse(l.payload_json || '{}');
    } catch {
      extra = {};
    }
    setForm({
      letter_type: l.letter_type,
      letter_date: l.letter_date,
      subject: l.subject,
      contact_id: l.contact_id ? String(l.contact_id) : '',
      recipient_name: l.recipient_name,
      recipient_title: l.recipient_title || '',
      recipient_address: l.recipient_address || '',
      recipient_phone: l.recipient_phone || '',
      sender_name: l.sender_name || '',
      sender_title: l.sender_title || '',
      attachment: l.attachment || '-',
      status: l.status || 'TERKIRIM',
      body_text: extra.body_text || '',
      vehicle_plate: extra.vehicle_plate || '',
      driver_name: extra.driver_name || '',
    });
    setShowForm(true);
  };

  const saveLetter = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.recipient_name.trim()) {
      notifyAlert('error', 'Perihal surat dan nama tujuan wajib diisi.', 'Validasi e-Surat');
      return;
    }
    const payload = {
      letter_type: form.letter_type,
      letter_date: form.letter_date,
      subject: form.subject,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      recipient_name: form.recipient_name,
      recipient_title: form.recipient_title,
      recipient_address: form.recipient_address,
      recipient_phone: form.recipient_phone,
      sender_name: form.sender_name,
      sender_title: form.sender_title,
      attachment: form.attachment,
      status: form.status,
      payload_json: JSON.stringify({
        body_text: form.body_text,
        vehicle_plate: form.vehicle_plate,
        driver_name: form.driver_name,
      }),
    };

    try {
      if (editingId) {
        await apiFetch(`/api/letters/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'e-Surat Diperbarui',
        });
      } else {
        await apiFetch('/api/letters', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'e-Surat Dibuat',
        });
      }
      setShowForm(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteLetter = async (l) => {
    if (!confirm(`Hapus surat ${l.letter_number}?`)) return;
    try {
      await apiFetch(`/api/letters/${l.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'e-Surat Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const parseExtra = (l) => {
    try {
      return JSON.parse(l?.payload_json || '{}');
    } catch {
      return {};
    }
  };

  return (
    <ProtectedPage menuId="esurat">
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">e-Surat Digital</h1>
            <p className="text-sm text-muted-foreground">
              Pembuatan &amp; cetak Surat Jalan, Surat Penawaran, dan Surat Kerjasama resmi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => openNew('SURAT_JALAN')}>
              <Plus className="h-4 w-4" />
              Surat Jalan
            </Button>
            <Button size="sm" variant="outline" onClick={() => openNew('SURAT_PENAWARAN')}>
              <Plus className="h-4 w-4" />
              Surat Penawaran
            </Button>
            <Button size="sm" variant="success" onClick={() => openNew('SURAT_KERJASAMA')}>
              <Plus className="h-4 w-4" />
              Surat Kerjasama
            </Button>
          </div>
        </div>

        <Tabs value={filterType || 'ALL'} onValueChange={(v) => setFilterType(v === 'ALL' ? '' : v)} className="no-print">
          <TabsList>
            <TabsTrigger value="ALL">Semua</TabsTrigger>
            <TabsTrigger value="SURAT_JALAN">Surat Jalan</TabsTrigger>
            <TabsTrigger value="SURAT_PENAWARAN">Surat Penawaran</TabsTrigger>
            <TabsTrigger value="SURAT_KERJASAMA">Surat Kerjasama</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card className="no-print">
          <CardContent className="p-4 space-y-4">
            <Input
              className="max-w-sm"
              placeholder="Cari nomor surat, perihal, tujuan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor &amp; Tanggal</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Perihal &amp; Tujuan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {letters.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
                      Belum ada e-Surat.
                    </TableCell>
                  </TableRow>
                ) : (
                  letters.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <div className="font-bold">{l.letter_number}</div>
                        <div className="text-xs text-muted-foreground">{formatDateID(l.letter_date)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{l.letter_type.replace('_', ' ')}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold">{l.subject}</div>
                        <div className="text-xs text-muted-foreground">Kepada: {l.recipient_name}</div>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{l.status}</Badge></TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="outline" onClick={() => setPreviewLetter(l)}>
                            <Printer className="h-3.5 w-3.5" />
                            Cetak
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => openEdit(l)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteLetter(l)}>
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

        {previewLetter && (
          <Card className="print-only-area border-2 border-primary/30 bg-white text-slate-900">
            <CardContent className="p-8 space-y-5">
              <div className="no-print flex justify-between border-b pb-3">
                <span className="font-bold text-sm">Pratinjau Cetak {previewLetter.letter_type.replace('_', ' ')}</span>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" /> Cetak PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPreviewLetter(null)}>Tutup</Button>
                </div>
              </div>
              <div className="border-b-2 border-slate-900 pb-4">
                <h2 className="text-xl font-extrabold">{companySettings.company_name}</h2>
                <p className="text-xs text-slate-600">{companySettings.address} • Telp: {companySettings.phone}</p>
              </div>
              <div className="text-sm space-y-1">
                <div>Nomor: <strong>{previewLetter.letter_number}</strong></div>
                <div>Perihal: <strong>{previewLetter.subject}</strong></div>
                <div>Lampiran: {previewLetter.attachment}</div>
              </div>
              <div className="text-sm">
                <div>Kepada Yth: <strong>{previewLetter.recipient_name}</strong> ({previewLetter.recipient_title})</div>
                <div className="text-xs text-slate-600">{previewLetter.recipient_address}</div>
              </div>
              {parseExtra(previewLetter).vehicle_plate && (
                <div className="rounded-lg border bg-slate-50 p-3 text-xs">
                  Kendaraan / NOPOL: <strong>{parseExtra(previewLetter).vehicle_plate}</strong> • Driver:{' '}
                  <strong>{parseExtra(previewLetter).driver_name}</strong>
                </div>
              )}
              <div className="whitespace-pre-line text-sm leading-relaxed">
                {parseExtra(previewLetter).body_text || 'Dengan hormat, bersama surat ini kami sampaikan dokumen resmi operasional perusahaan.'}
              </div>
              <div className="flex justify-end pt-8">
                <div className="text-center text-xs">
                  <div>{companySettings.city || 'Jakarta'}, {formatDateID(previewLetter.letter_date)}</div>
                  <div className="mt-14 font-bold underline">{previewLetter.sender_name}</div>
                  <div className="text-slate-600">{previewLetter.sender_title}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit e-Surat' : `Buat ${form.letter_type.replace('_', ' ')}`}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveLetter} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tanggal Surat</Label>
                <Input type="date" value={form.letter_date} onChange={(e) => setForm({ ...form, letter_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Pilih Relasi (Opsional)</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.contact_id}
                  onChange={(e) => {
                    const c = contacts.find((x) => String(x.id) === e.target.value);
                    setForm({
                      ...form,
                      contact_id: e.target.value,
                      recipient_name: c ? c.name : form.recipient_name,
                      recipient_address: c ? c.address : form.recipient_address,
                      recipient_phone: c ? c.phone : form.recipient_phone,
                    });
                  }}
                >
                  <option value="">-- Isi Manual --</option>
                  {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Perihal / Judul Surat *</Label>
              <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Tujuan *</Label>
                <Input value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Alamat Tujuan</Label>
                <Input value={form.recipient_address} onChange={(e) => setForm({ ...form, recipient_address: e.target.value })} />
              </div>
            </div>
            {form.letter_type === 'SURAT_JALAN' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>NOPOL Kendaraan</Label>
                  <Input value={form.vehicle_plate} onChange={(e) => setForm({ ...form, vehicle_plate: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Driver</Label>
                  <Input value={form.driver_name} onChange={(e) => setForm({ ...form, driver_name: e.target.value })} />
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Isi / Keterangan Surat</Label>
              <textarea
                rows={4}
                className="w-full rounded-xl border border-input bg-background p-3 text-sm"
                value={form.body_text}
                onChange={(e) => setForm({ ...form, body_text: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Penandatangan</Label>
                <Input value={form.sender_name} onChange={(e) => setForm({ ...form, sender_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Jabatan</Label>
                <Input value={form.sender_title} onChange={(e) => setForm({ ...form, sender_title: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
              <Button type="submit">Simpan e-Surat</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
