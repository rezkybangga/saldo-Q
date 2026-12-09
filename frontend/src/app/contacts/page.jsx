'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Crosshair,
  Edit3,
  ExternalLink,
  Factory,
  HardHat,
  Landmark,
  MapPin,
  Plus,
  Store,
  Tag,
  Trash2,
  Truck,
  UserRound,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { extractCoordsFromMapsUrl } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const CATEGORY_ICONS = [
  { key: 'building', label: 'Perusahaan', icon: Building2 },
  { key: 'hard-hat', label: 'Kontraktor', icon: HardHat },
  { key: 'factory', label: 'Pabrik / AMP', icon: Factory },
  { key: 'truck', label: 'Ekspedisi', icon: Truck },
  { key: 'landmark', label: 'Instansi', icon: Landmark },
  { key: 'store', label: 'Toko / Retail', icon: Store },
  { key: 'briefcase', label: 'Vendor / Mitra', icon: Briefcase },
  { key: 'user', label: 'Perorangan', icon: UserRound },
];

function resolveCategoryIconKey(marker, name = '') {
  const byKey = CATEGORY_ICONS.find((item) => item.key === marker);
  if (byKey) return byKey.key;

  const lower = String(name || '').toLowerCase();
  if (/vendor|supplier|mitra/.test(lower)) return 'briefcase';
  if (/instansi|dinas|pemerintah|pupr/.test(lower)) return 'landmark';
  if (/proyek|kontraktor|konstruksi/.test(lower)) return 'hard-hat';
  if (/pabrik|amp|batching|mix/.test(lower)) return 'factory';
  if (/ekspedisi|armada|truk|logistik/.test(lower)) return 'truck';
  if (/toko|bangunan|retail/.test(lower)) return 'store';
  if (/perorangan|pribadi|individu/.test(lower)) return 'user';
  return 'building';
}

function getCategoryIconComponent(marker, name = '') {
  const byKey = CATEGORY_ICONS.find((item) => item.key === marker);
  if (byKey) return byKey.icon;

  // Smart fallback for legacy hex values already saved in DB
  const lower = String(name || '').toLowerCase();
  if (/vendor|supplier|mitra/.test(lower)) return Briefcase;
  if (/instansi|dinas|pemerintah|pupr/.test(lower)) return Landmark;
  if (/proyek|kontraktor|konstruksi/.test(lower)) return HardHat;
  if (/pabrik|amp|batching|mix/.test(lower)) return Factory;
  if (/ekspedisi|armada|truk|logistik/.test(lower)) return Truck;
  if (/toko|bangunan|retail/.test(lower)) return Store;
  if (/perorangan|pribadi|individu/.test(lower)) return UserRound;
  if (/pelanggan|customer|pt|cv/.test(lower)) return Building2;
  return Tag;
}

export default function ContactsPage() {
  const [categories, setCategories] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [filterCatId, setFilterCatId] = useState('');
  const [search, setSearch] = useState('');

  const [showContactModal, setShowContactModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingCatId, setEditingCatId] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', color: 'building' });

  const [form, setForm] = useState({
    category_id: '',
    name: '',
    pic_name: '',
    phone: '',
    email: '',
    address: '',
    maps_url: '',
    latitude: '',
    longitude: '',
    notes: '',
  });

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);

  const loadAll = useCallback(async () => {
    try {
      const [cats, list] = await Promise.all([
        apiFetch('/api/contact-categories'),
        apiFetch(`/api/contacts?category_id=${encodeURIComponent(filterCatId)}&q=${encodeURIComponent(search)}`),
      ]);
      setCategories(cats || []);
      setContacts(list || []);
    } catch {
      // handled
    }
  }, [filterCatId, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!showContactModal) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled || !mapContainerRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !mapContainerRef.current) return;

      const lat = Number(form.latitude) || -6.2088;
      const lng = Number(form.longitude) || 106.8456;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
      }

      const map = L.map(mapContainerRef.current).setView([lat, lng], form.latitude ? 15 : 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      const updatePin = (newLat, newLng) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([newLat, newLng]);
        } else {
          markerRef.current = L.circleMarker([newLat, newLng], {
            radius: 9,
            color: '#0d9468',
            fillColor: '#10b981',
            fillOpacity: 0.9,
          }).addTo(map);
        }
        setForm((prev) => ({
          ...prev,
          latitude: String(newLat.toFixed(6)),
          longitude: String(newLng.toFixed(6)),
          maps_url: prev.maps_url || `https://maps.google.com/?q=${newLat.toFixed(6)},${newLng.toFixed(6)}`,
        }));
      };

      if (form.latitude && form.longitude) {
        markerRef.current = L.circleMarker([lat, lng], {
          radius: 9,
          color: '#0d9468',
          fillColor: '#10b981',
          fillOpacity: 0.9,
        }).addTo(map);
      }

      map.on('click', (e) => updatePin(e.latlng.lat, e.latlng.lng));
      mapInstanceRef.current = map;
      setTimeout(() => map.invalidateSize(), 200);
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showContactModal]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      category_id: categories[0] ? String(categories[0].id) : '',
      name: '',
      pic_name: '',
      phone: '',
      email: '',
      address: '',
      maps_url: '',
      latitude: '',
      longitude: '',
      notes: '',
    });
    setShowContactModal(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      category_id: String(c.category_id),
      name: c.name,
      pic_name: c.pic_name || '',
      phone: c.phone,
      email: c.email || '',
      address: c.address,
      maps_url: c.maps_url || '',
      latitude: c.latitude ?? '',
      longitude: c.longitude ?? '',
      notes: c.notes || '',
    });
    setShowContactModal(true);
  };

  const handleMapsUrlPaste = (url) => {
    setForm((prev) => {
      const coords = extractCoordsFromMapsUrl(url);
      if (coords) {
        return {
          ...prev,
          maps_url: url,
          latitude: String(coords.lat),
          longitude: String(coords.lng),
        };
      }
      return { ...prev, maps_url: url };
    });
  };

  const detectGps = () => {
    if (!navigator.geolocation) {
      notifyAlert('error', 'Browser tidak mendukung GPS.', 'GPS');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          latitude: lat,
          longitude: lng,
          maps_url: `https://maps.google.com/?q=${lat},${lng}`,
        }));
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([Number(lat), Number(lng)], 15);
        }
      },
      () => notifyAlert('error', 'Gagal mendeteksi lokasi GPS.', 'GPS')
    );
  };

  const saveContact = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      category_id: Number(form.category_id),
      latitude: form.latitude !== '' ? Number(form.latitude) : null,
      longitude: form.longitude !== '' ? Number(form.longitude) : null,
    };
    try {
      if (editingId) {
        await apiFetch(`/api/contacts/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Kontak Diperbarui',
        });
      } else {
        await apiFetch('/api/contacts', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'Kontak Disimpan',
        });
      }
      setShowContactModal(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteContact = async (c) => {
    if (!confirm(`Hapus kontak "${c.name}"?`)) return;
    try {
      await apiFetch(`/api/contacts/${c.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Kontak Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const startEditCategory = (cat) => {
    setEditingCatId(cat.id);
    setCatForm({
      name: cat.name || '',
      color: resolveCategoryIconKey(cat.color, cat.name),
    });
  };

  const cancelEditCategory = () => {
    setEditingCatId(null);
    setCatForm({ name: '', color: 'building' });
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      if (editingCatId) {
        await apiFetch(`/api/contact-categories/${editingCatId}`, {
          method: 'PUT',
          body: catForm,
          notifySuccess: true,
          successTitle: 'Kategori Diperbarui',
        });
      } else {
        await apiFetch('/api/contact-categories', {
          method: 'POST',
          body: catForm,
          notifySuccess: true,
          successTitle: 'Kategori Ditambahkan',
        });
      }
      setEditingCatId(null);
      setCatForm({ name: '', color: 'building' });
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteCategory = async (cat) => {
    if ((cat.usage_count || 0) > 0) {
      notifyAlert(
        'error',
        `Kategori "${cat.name}" masih dipakai oleh ${cat.usage_count} customer. Pindahkan atau hapus data customer terlebih dahulu.`,
        'Kategori Masih Dipakai'
      );
      return;
    }
    if (!confirm(`Hapus kategori "${cat.name}" yang tidak terpakai?`)) return;
    try {
      await apiFetch(`/api/contact-categories/${cat.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Kategori Dihapus',
      });
      if (String(filterCatId) === String(cat.id)) {
        setFilterCatId('');
      }
      if (editingCatId === cat.id) {
        cancelEditCategory();
      }
      await loadAll();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="contacts">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Data Customer</h1>
            <p className="text-sm text-muted-foreground">
              Kelola data customer, vendor, instansi, kategori baru, dan pin lokasi Maps interaktif.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowCatModal(true)}>
              <Tag className="h-4 w-4" />
              Kelola Kategori
            </Button>
            <Button size="sm" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Tambah Customer
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={filterCatId === '' ? 'default' : 'outline'}
            onClick={() => setFilterCatId('')}
          >
            Semua ({contacts.length})
          </Button>
          {categories.map((cat) => {
            const CatIcon = getCategoryIconComponent(cat.color, cat.name);
            return (
              <Button
                key={cat.id}
                size="sm"
                variant={String(filterCatId) === String(cat.id) ? 'default' : 'outline'}
                onClick={() => setFilterCatId(String(cat.id))}
                className="gap-1.5"
              >
                <CatIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{cat.name}</span>
                <span className="rounded-full bg-background/20 px-1.5 py-0.2 text-[10px] font-bold opacity-80">
                  {cat.usage_count || 0}
                </span>
              </Button>
            );
          })}
        </div>

        <Card>
          <CardContent className="p-4 space-y-4">
            <Input
              className="max-w-sm"
              placeholder="Cari nama customer, PIC, nomor HP, alamat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama &amp; Kategori</TableHead>
                  <TableHead>Kontak &amp; PIC</TableHead>
                  <TableHead>Alamat &amp; Maps</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-28 text-center text-muted-foreground">
                      Belum ada data customer.
                    </TableCell>
                  </TableRow>
                ) : (
                  contacts.map((c) => {
                    const CatIcon = getCategoryIconComponent(c.category_color, c.category_name);
                    return (
                      <TableRow key={c.id}>
                        <TableCell>
                          <div className="font-bold">{c.name}</div>
                          <span className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/45 px-2 py-0.5 text-[11px] font-semibold text-foreground/85">
                            <CatIcon className="h-3 w-3 text-muted-foreground" />
                            {c.category_name}
                          </span>
                        </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold">{c.phone}</div>
                        {c.pic_name && <div className="text-muted-foreground">PIC: {c.pic_name}</div>}
                        {c.email && <div className="text-muted-foreground">{c.email}</div>}
                      </TableCell>
                      <TableCell className="text-xs max-w-md">
                        <div>{c.address}</div>
                        {(c.maps_url || c.latitude) && (
                          <a
                            href={c.maps_url || `https://maps.google.com/?q=${c.latitude},${c.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            Buka di Google Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openEdit(c)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteContact(c)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Contact Form Modal + Leaflet Map */}
      <Dialog open={showContactModal} onOpenChange={setShowContactModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Data Customer' : 'Tambah Customer Baru'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveContact} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Kategori *</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Nama Perusahaan / Perorangan *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Nama PIC</Label>
                <Input value={form.pic_name} onChange={(e) => setForm({ ...form, pic_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>No. HP / WA *</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Alamat Lengkap *</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
            </div>

            <div className="rounded-xl border bg-muted/20 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Pin Lokasi Peta &amp; Link Google Maps</Label>
                <Button type="button" size="sm" variant="outline" onClick={detectGps}>
                  <Crosshair className="h-3.5 w-3.5" />
                  Gunakan GPS Saat Ini
                </Button>
              </div>
              <Input
                placeholder="Tempel link Google Maps (koordinat diekstrak otomatis)"
                value={form.maps_url}
                onChange={(e) => handleMapsUrlPaste(e.target.value)}
              />
              <div ref={mapContainerRef} className="h-52 w-full rounded-xl border overflow-hidden z-0" />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Latitude"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                />
                <Input
                  placeholder="Longitude"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowContactModal(false)}>Batal</Button>
              <Button type="submit">Simpan Customer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Categories Modal */}
      <Dialog
        open={showCatModal}
        onOpenChange={(open) => {
          setShowCatModal(open);
          if (!open) cancelEditCategory();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCatId ? 'Edit Kategori Customer' : 'Kelola Kategori Customer'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-3">
            <div className="space-y-1.5">
              <Label>{editingCatId ? 'Ubah Nama Kategori' : 'Nama Kategori Baru'}</Label>
              <Input
                placeholder="Contoh: Kontraktor / Proyek"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pilih Ikon Penanda Kategori</Label>
              <div className="grid grid-cols-4 gap-2">
                {CATEGORY_ICONS.map((item) => {
                  const IconComp = item.icon;
                  const active = catForm.color === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setCatForm({ ...catForm, color: item.key })}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition ${
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30'
                          : 'border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                      }`}
                    >
                      <IconComp className="h-4 w-4" />
                      <span className="truncate max-w-full">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2">
              {editingCatId && (
                <Button type="button" variant="outline" className="flex-1" onClick={cancelEditCategory}>
                  Batal Edit
                </Button>
              )}
              <Button type="submit" className="flex-1">
                {editingCatId ? (
                  <>
                    <Edit3 className="h-4 w-4" />
                    Simpan Perubahan
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Tambah Kategori
                  </>
                )}
              </Button>
            </div>
          </form>
          <div className="space-y-2 pt-2 max-h-64 overflow-y-auto">
            {categories.length === 0 ? (
              <div className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
                Belum ada kategori customer.
              </div>
            ) : (
              categories.map((cat) => {
                const used = Number(cat.usage_count || 0);
                const CatIcon = getCategoryIconComponent(cat.color, cat.name);
                const isEditingThis = editingCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-sm transition ${
                      isEditingThis ? 'border-primary bg-primary/5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground/80">
                        <CatIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{cat.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {used > 0 ? `Dipakai ${used} customer` : 'Tidak terpakai'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant={isEditingThis ? 'default' : 'ghost'}
                        className="h-8 px-2.5 text-xs"
                        onClick={() => startEditCategory(cat)}
                        title="Edit nama atau ikon kategori"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      {used > 0 ? (
                        <Badge
                          variant="secondary"
                          title="Pindahkan atau hapus data customer terlebih dahulu untuk menghapus kategori ini"
                        >
                          Dipakai ({used})
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10"
                          onClick={() => deleteCategory(cat)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
