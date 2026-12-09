'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  MapPin,
  Navigation,
  Package,
  RefreshCw,
  Send,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function FleetPage() {
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    asset_id: '',
    driver_id: '',
    driver_name: '',
    destination: '',
    cargo_info: '',
    reference: '',
    notes: '',
  });

  const loadFleet = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/fleet');
      setVehicles(data?.vehicles || []);
      setDrivers(data?.drivers || []);
      setLogs(data?.logs || []);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFleet();
  }, [loadFleet]);

  const openDispatchModal = (presetVehicle = null, presetDriver = null) => {
    const firstStandbyTruck = presetVehicle || vehicles.find((v) => v.dispatch_status !== 'DELIVERING') || vehicles[0];
    const firstStandbyDriver = presetDriver || drivers.find((d) => d.duty_status !== 'DELIVERING') || drivers[0];
    setDispatchForm({
      asset_id: firstStandbyTruck ? String(firstStandbyTruck.id) : '',
      driver_id: firstStandbyDriver ? String(firstStandbyDriver.id) : '',
      driver_name: firstStandbyDriver?.full_name || '',
      destination: '',
      cargo_info: '',
      reference: '',
      notes: '',
    });
    setDispatchOpen(true);
  };

  const submitDispatch = async (e) => {
    e.preventDefault();
    if (!dispatchForm.asset_id || !dispatchForm.destination.trim()) {
      notifyAlert('error', 'Pilih truk dan isi tujuan pengiriman.', 'Validasi Pengiriman');
      return;
    }
    try {
      await apiFetch('/api/fleet/dispatch', {
        method: 'POST',
        body: {
          asset_id: Number(dispatchForm.asset_id),
          driver_id: dispatchForm.driver_id ? Number(dispatchForm.driver_id) : null,
          driver_name: dispatchForm.driver_name,
          destination: dispatchForm.destination,
          cargo_info: dispatchForm.cargo_info,
          reference: dispatchForm.reference,
          notes: dispatchForm.notes,
        },
        notifySuccess: true,
        successTitle: 'Pengiriman Dimulai',
      });
      setDispatchOpen(false);
      await loadFleet();
    } catch {
      // handled
    }
  };

  const completeDispatch = async (logId) => {
    try {
      await apiFetch(`/api/fleet/dispatch/${logId}/complete`, {
        method: 'POST',
        notifySuccess: true,
        successTitle: 'Pengiriman Selesai',
      });
      await loadFleet();
    } catch {
      // handled
    }
  };

  const toggleVehicleStatus = async (v, nextStatus) => {
    try {
      await apiFetch(`/api/fleet/vehicles/${v.id}/status`, {
        method: 'POST',
        body: { status: nextStatus, destination: v.current_destination, driver_name: v.current_driver_name },
        notifySuccess: true,
        successTitle: 'Status Truk Diperbarui',
      });
      await loadFleet();
    } catch {
      // handled
    }
  };

  const toggleDriverStatus = async (d, nextStatus) => {
    try {
      await apiFetch(`/api/fleet/drivers/${d.id}/status`, {
        method: 'POST',
        body: { status: nextStatus, destination: d.current_destination },
        notifySuccess: true,
        successTitle: 'Status Driver Diperbarui',
      });
      await loadFleet();
    } catch {
      // handled
    }
  };

  const deleteLog = async (l) => {
    if (!confirm('Hapus riwayat pengiriman ini?')) return;
    try {
      await apiFetch(`/api/fleet/dispatch/${l.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Log Dihapus',
      });
      await loadFleet();
    } catch {
      // handled
    }
  };

  const deliveringVehicles = vehicles.filter((v) => v.dispatch_status === 'DELIVERING').length;
  const standbyVehicles = vehicles.length - deliveringVehicles;
  const deliveringDrivers = drivers.filter((d) => d.duty_status === 'DELIVERING').length;
  const standbyDrivers = drivers.length - deliveringDrivers;

  return (
    <ProtectedPage menuId="fleet">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Monitoring Armada Truk &amp; Driver</h1>
            <p className="text-sm text-muted-foreground">
              Pantau status truk aset (NOPOL) dan nama driver: sedang mengirim barang atau ready standby di kantor.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={loadFleet} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => openDispatchModal()} disabled={vehicles.length === 0}>
              <Send className="h-4 w-4" />
              + Tugaskan Pengiriman
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="border-t-4 border-t-amber-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Truk Mengirim</CardDescription>
              <CardTitle className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {deliveringVehicles} Unit
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">Sedang di perjalanan</CardContent>
          </Card>

          <Card className="border-t-4 border-t-emerald-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Truk Ready Standby</CardDescription>
              <CardTitle className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {standbyVehicles} Unit
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">Siap muat di kantor</CardContent>
          </Card>

          <Card className="border-t-4 border-t-sky-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Driver Mengirim</CardDescription>
              <CardTitle className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                {deliveringDrivers} Orang
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">Terkirim / bertugas di jalan</CardContent>
          </Card>

          <Card className="border-t-4 border-t-primary">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Driver Standby Kantor</CardDescription>
              <CardTitle className="text-2xl font-extrabold tabular-nums">{standbyDrivers} Orang</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">Ready di kantor / pool</CardContent>
          </Card>
        </div>

        <Tabs defaultValue="monitoring">
          <TabsList>
            <TabsTrigger value="monitoring">Status Truk &amp; Driver Live</TabsTrigger>
            <TabsTrigger value="logs">Riwayat Pengiriman ({logs.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="monitoring" className="space-y-6">
            {/* Trucks Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Truck className="h-4 w-4 text-primary" />
                  Armada Truk / Kendaraan Aset ({vehicles.length})
                </h2>
                <Link href="/assets" className="text-xs font-semibold text-primary hover:underline">
                  Kelola Aset &amp; NOPOL &rarr;
                </Link>
              </div>

              {vehicles.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Belum ada aset kategori Kendaraan atau yang memiliki NOPOL. Tambahkan truk di menu{' '}
                    <Link href="/assets" className="font-bold text-primary underline">
                      Aset Perusahaan
                    </Link>
                    .
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {vehicles.map((v) => {
                    const isDelivering = v.dispatch_status === 'DELIVERING';
                    const activeLog = logs.find((l) => l.asset_id === v.id && l.status === 'DELIVERING');
                    return (
                      <Card
                        key={v.id}
                        className={
                          isDelivering
                            ? 'border-amber-500/50 bg-amber-500/5'
                            : 'border-emerald-500/35 bg-emerald-500/5'
                        }
                      >
                        <CardContent className="p-4 space-y-3">
                          <div className="flex items-start gap-3">
                            <img
                              src={v.item_photo || '/images/no-image.svg'}
                              alt={v.name}
                              className="h-16 w-20 shrink-0 rounded-xl border bg-muted object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold leading-tight truncate">{v.name}</div>
                                <Badge variant={isDelivering ? 'warning' : 'success'} className="shrink-0">
                                  {isDelivering ? 'MENGIRIM BARANG' : 'STANDBY KANTOR'}
                                </Badge>
                              </div>
                              <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold tracking-wider text-white dark:bg-slate-800">
                                {v.plate_number || 'NOPOL BELUM DIISI'}
                              </div>
                              <div className="mt-1 text-xs text-muted-foreground truncate">
                                Kode: {v.asset_code} • Kondisi: {v.condition_status}
                              </div>
                            </div>
                          </div>

                          {isDelivering ? (
                            <div className="rounded-xl border border-amber-500/30 bg-background/80 p-2.5 text-xs space-y-1">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                                Driver: {v.current_driver_name || '-'}
                              </div>
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5" />
                                Tujuan: {v.current_destination || '-'}
                              </div>
                              {v.current_cargo && (
                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                  <Package className="h-3.5 w-3.5" />
                                  Muatan: {v.current_cargo}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="rounded-xl border border-emerald-500/20 bg-background/60 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                              Truk siap digunakan di lokasi: {v.location || 'Kantor / Pool'}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2">
                            {isDelivering ? (
                              <Button
                                size="sm"
                                variant="success"
                                className="flex-1"
                                onClick={() =>
                                  activeLog ? completeDispatch(activeLog.id) : toggleVehicleStatus(v, 'STANDBY')
                                }
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Kembali Standby di Kantor
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                className="flex-1"
                                onClick={() => openDispatchModal(v, null)}
                              >
                                <Navigation className="h-4 w-4" />
                                Kirim Barang
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Drivers Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  Monitoring Status Driver ({drivers.length})
                </h2>
                <Link href="/structural" className="text-xs font-semibold text-primary hover:underline">
                  Kelola Data Driver / Struktural &rarr;
                </Link>
              </div>

              {drivers.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-sm text-muted-foreground">
                    Belum ada data <strong>Driver</strong> yang terdaftar. Silakan tambahkan personil dengan kategori
                    jabatan <strong>Driver</strong> di menu{' '}
                    <Link href="/structural" className="font-semibold text-primary hover:underline">
                      Struktural
                    </Link>
                    .
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {drivers.map((d) => {
                    const isOnDuty = d.duty_status === 'DELIVERING';
                    return (
                      <Card key={d.id}>
                        <CardContent className="p-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border bg-muted">
                              <img
                                src={d.photo_url || '/images/no-image.svg'}
                                alt={d.full_name}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.src = '/images/no-image.svg';
                                }}
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold truncate">{d.full_name}</span>
                                <Badge variant={isOnDuty ? 'warning' : 'success'}>
                                  {isOnDuty ? 'TERKIRIM / MENGIRIM' : 'STANDBY KANTOR'}
                                </Badge>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {d.position_title || d.category_name || 'Driver'} {d.phone ? `• ${d.phone}` : ''}
                              </div>
                              {isOnDuty && (
                                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                                  Armada: {d.current_vehicle_plate || '-'} &rarr; {d.current_destination || '-'}
                                </div>
                              )}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleDriverStatus(d, isOnDuty ? 'STANDBY' : 'DELIVERING')}
                          >
                            {isOnDuty ? 'Set Standby' : 'Set Kirim'}
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="logs">
            <Card>
              <CardContent className="p-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Waktu Berangkat</TableHead>
                      <TableHead>Truk &amp; NOPOL</TableHead>
                      <TableHead>Driver</TableHead>
                      <TableHead>Tujuan &amp; Muatan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-center">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                          Belum ada riwayat pengiriman armada.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="text-xs">
                            <div className="font-semibold">{l.departed_at}</div>
                            {l.returned_at && (
                              <div className="text-muted-foreground">Kembali: {l.returned_at}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="font-bold">{l.vehicle_name}</div>
                            <div className="font-mono text-xs text-muted-foreground">{l.plate_number || '-'}</div>
                          </TableCell>
                          <TableCell className="font-semibold">{l.driver_name}</TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold">{l.destination}</div>
                            <div className="text-muted-foreground">
                              {l.cargo_info || '-'} {l.reference ? `• Ref: ${l.reference}` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={l.status === 'DELIVERING' ? 'warning' : 'success'}>
                              {l.status === 'DELIVERING' ? 'SEDANG MENGIRIM' : 'SELESAI (STANDBY)'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="inline-flex gap-1.5">
                              {l.status === 'DELIVERING' && (
                                <Button size="sm" variant="success" onClick={() => completeDispatch(l.id)}>
                                  Selesai
                                </Button>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => deleteLog(l)}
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
        </Tabs>
      </div>

      {/* Modal Tugaskan Pengiriman */}
      <Dialog open={dispatchOpen} onOpenChange={setDispatchOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tugaskan Pengiriman Truk &amp; Driver</DialogTitle>
            <DialogDescription>
              Truk dan driver yang dipilih otomatis berubah status menjadi Mengirim Barang.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitDispatch} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Pilih Truk Aset (NOPOL)</Label>
              <select
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                value={dispatchForm.asset_id}
                onChange={(e) => setDispatchForm({ ...dispatchForm, asset_id: e.target.value })}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.plate_number || 'Tanpa NOPOL'} ({v.dispatch_status || 'STANDBY'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Pilih Driver (Struktural)</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={dispatchForm.driver_id}
                  onChange={(e) => {
                    const drv = drivers.find((d) => String(d.id) === e.target.value);
                    setDispatchForm({
                      ...dispatchForm,
                      driver_id: e.target.value,
                      driver_name: drv?.full_name || dispatchForm.driver_name,
                    });
                  }}
                >
                  <option value="">-- Ketik Manual --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.duty_status || 'STANDBY'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Nama Driver</Label>
                <Input
                  placeholder="Nama driver bertugas"
                  value={dispatchForm.driver_name}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, driver_name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Tujuan Pengiriman *</Label>
              <Input
                placeholder="Contoh: Proyek Tol Cipali / PT Karya Beton"
                value={dispatchForm.destination}
                onChange={(e) => setDispatchForm({ ...dispatchForm, destination: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Muatan / Barang</Label>
                <Input
                  placeholder="Contoh: Koral Split 2-3 (18 Ton)"
                  value={dispatchForm.cargo_info}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, cargo_info: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>No. Invoice / Surat Jalan</Label>
                <Input
                  placeholder="Opsional"
                  value={dispatchForm.reference}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, reference: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDispatchOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Berangkatkan Pengiriman</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
