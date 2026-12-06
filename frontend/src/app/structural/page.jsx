'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function StructuralPage() {
  const [members, setMembers] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    full_name: '',
    position_type: 'DIREKTUR',
    position_title: 'Direktur',
    nip: '',
    phone: '',
    email: '',
    is_active: true,
  });

  const loadMembers = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/structural?position_type=${encodeURIComponent(filterType)}`);
      setMembers(data || []);
    } catch {
      // handled
    }
  }, [filterType]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const openNew = (type = 'DIREKTUR') => {
    setEditingId(null);
    setForm({
      full_name: '',
      position_type: type,
      position_title: type === 'DIREKTUR' ? 'Direktur' : 'Driver / Pegawai',
      nip: '',
      phone: '',
      email: '',
      is_active: true,
    });
    setShowModal(true);
  };

  const openEdit = (m) => {
    setEditingId(m.id);
    setForm({
      full_name: m.full_name,
      position_type: m.position_type,
      position_title: m.position_title,
      nip: m.nip || '',
      phone: m.phone || '',
      email: m.email || '',
      is_active: Boolean(m.is_active),
    });
    setShowModal(true);
  };

  const saveMember = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      notifyAlert('error', 'Nama lengkap wajib diisi.', 'Validasi Struktural');
      return;
    }
    try {
      if (editingId) {
        await apiFetch(`/api/structural/${editingId}`, {
          method: 'PUT',
          body: form,
          notifySuccess: true,
          successTitle: 'Struktural Diperbarui',
        });
      } else {
        await apiFetch('/api/structural', {
          method: 'POST',
          body: form,
          notifySuccess: true,
          successTitle: 'Struktural Ditambahkan',
        });
      }
      setShowModal(false);
      await loadMembers();
    } catch {
      // handled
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
      await loadMembers();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="structural">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Struktural — Direktur, Pegawai &amp; Driver</h1>
            <p className="text-sm text-muted-foreground">
              Terhubung ke pilihan TTD Dokumen/e-Surat dan Monitoring Driver pada menu Armada Truk.
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => openNew('DIREKTUR')}>
              <Plus className="h-4 w-4" />
              Tambah Direktur
            </Button>
            <Button variant="success" size="sm" onClick={() => openNew('PEGAWAI')}>
              <Plus className="h-4 w-4" />
              Tambah Pegawai / Driver
            </Button>
          </div>
        </div>

        <Tabs value={filterType || 'ALL'} onValueChange={(v) => setFilterType(v === 'ALL' ? '' : v)}>
          <TabsList>
            <TabsTrigger value="ALL">Semua ({members.length})</TabsTrigger>
            <TabsTrigger value="DIREKTUR">Direktur</TabsTrigger>
            <TabsTrigger value="PEGAWAI">Pegawai &amp; Driver</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card>
          <CardContent className="p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Lengkap</TableHead>
                  <TableHead>Kategori &amp; Jabatan</TableHead>
                  <TableHead>Kontak &amp; NIP</TableHead>
                  <TableHead>Status Tugas / Driver</TableHead>
                  <TableHead>Status TTD</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      Belum ada data Struktural.
                    </TableCell>
                  </TableRow>
                ) : (
                  members.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-bold">{m.full_name}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant={m.position_type === 'DIREKTUR' ? 'info' : 'warning'}>
                            {m.position_type}
                          </Badge>
                          <span className="text-sm font-medium">{m.position_title}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{m.phone || '-'}</div>
                        {m.nip && <div className="text-muted-foreground">NIP: {m.nip}</div>}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.duty_status === 'DELIVERING' ? 'warning' : 'success'}>
                          {m.duty_status === 'DELIVERING'
                            ? `MENGIRIM (${m.current_vehicle_plate || 'Truk'})`
                            : 'STANDBY KANTOR'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.is_active ? 'success' : 'secondary'}>
                          {m.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openEdit(m)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteMember(m)}>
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
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Data Struktural' : 'Tambah Direktur / Pegawai / Driver'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveMember} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.position_type}
                  onChange={(e) => setForm({ ...form, position_type: e.target.value })}
                >
                  <option value="DIREKTUR">DIREKTUR</option>
                  <option value="PEGAWAI">PEGAWAI / DRIVER</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Jabatan</Label>
                <Input
                  placeholder="Direktur / Driver Truk / Admin"
                  value={form.position_title}
                  onChange={(e) => setForm({ ...form, position_title: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Nama Lengkap *</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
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
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 accent-emerald-600"
              />
              <span>Aktif (Tampil di pilihan TTD &amp; Driver)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Batal</Button>
              <Button type="submit">Simpan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
