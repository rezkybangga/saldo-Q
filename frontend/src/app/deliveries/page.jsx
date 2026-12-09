'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  LayoutList,
  Plus,
  Printer,
  Search,
  Table2,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatNumberID, formatRupiah, todayISO } from '@/lib/format';
import { printDeliveryReportPDF } from '@/lib/deliveryPdfPrint';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function parseDecimalID(val) {
  if (val === null || val === undefined || val === '' || val === '-') return 0;
  let s = String(val).replace(/Rp/gi, '').replace(/\s+/g, '').trim();
  if (!s || s === '-') return 0;
  // If formatted like "85.000" (thousands dot, no comma)
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseQtyInput(val) {
  if (val === null || val === undefined || val === '' || val === '-') return 0;
  const s = String(val).replace(/\s+/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normalizeImportedDate(rawDate, defaultMonth = '2026-08') {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/]([A-Za-z]{3})[-/](\d{2,4})$/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const [yr, mo] = (defaultMonth || '2026-08').split('-');
    return `${yr}-${mo}-${day}`;
  }
  const mNum = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (mNum) {
    const day = mNum[1].padStart(2, '0');
    const mon = mNum[2].padStart(2, '0');
    const yr = mNum[3].length === 2 ? `20${mNum[3]}` : mNum[3];
    return `${yr}-${mon}-${day}`;
  }
  return '';
}

function parseDeliveryPaste(text, defaultMonth = '2026-08') {
  const lines = String(text || '').split(/\r?\n/);
  const rows = [];
  let currentDate = `${defaultMonth || '2026-08'}-01`;

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const cols = rawLine.includes('\t')
      ? rawLine.split('\t').map((c) => c.trim())
      : rawLine.split('|').map((c) => c.trim()).filter((_, i, arr) => !(i === 0 && arr[0] === '') && !(i === arr.length - 1 && arr[arr.length - 1] === ''));

    if (cols.length < 6) continue;
    const joined = cols.join(' ').toUpperCase();
    if (
      joined.includes('KETERANGAN') ||
      joined.includes('JENIS MATERIAL') ||
      joined.includes('ABU BATU') ||
      joined.includes('QTT')
    ) {
      continue;
    }

    const tgl = cols[1] || '';
    const desc = cols[2] || '';
    if (!desc || desc.toUpperCase().startsWith('TOTAL')) continue;

    const normDate = normalizeImportedDate(tgl, defaultMonth);
    if (normDate) currentDate = normDate;

    const plate = (cols[3] || '').toUpperCase();
    const unit = (cols[4] || 'TON').toUpperCase() || 'TON';

    const abuQty = parseQtyInput(cols[5]);
    const abuPrice = parseDecimalID(cols[6]);
    const abuTotal = parseDecimalID(cols[7]);

    const medQty = parseQtyInput(cols[8]);
    const medPrice = parseDecimalID(cols[9]);
    const medTotal = parseDecimalID(cols[10]);

    const s12Qty = parseQtyInput(cols[11]);
    const s12Price = parseDecimalID(cols[12]);
    const s12Total = parseDecimalID(cols[13]);

    const s11Qty = parseQtyInput(cols[14]);
    const s11Price = parseDecimalID(cols[15]);
    const s11Total = parseDecimalID(cols[16]);

    const hasAny =
      abuQty > 0 || abuTotal > 0 ||
      medQty > 0 || medTotal > 0 ||
      s12Qty > 0 || s12Total > 0 ||
      s11Qty > 0 || s11Total > 0;
    if (!hasAny) continue;

    rows.push({
      delivery_date: currentDate,
      description: desc,
      plate_number: plate,
      unit,
      abu_batu_qty: abuQty,
      abu_batu_price: abuPrice,
      abu_batu_total: abuTotal,
      medium_qty: medQty,
      medium_price: medPrice,
      medium_total: medTotal,
      split12_qty: s12Qty,
      split12_price: s12Price,
      split12_total: s12Total,
      split11_qty: s11Qty,
      split11_price: s11Price,
      split11_total: s11Total,
      notes: '',
    });
  }
  return rows;
}

const EMPTY_FORM = {
  delivery_date: '2026-08-01',
  description: '',
  plate_number: '',
  unit: 'TON',
  abu_batu_qty: '',
  abu_batu_price: '',
  medium_qty: '',
  medium_price: '',
  split12_qty: '',
  split12_price: '',
  split11_qty: '',
  split11_price: '',
  notes: '',
};

const MATERIAL_CONFIG = [
  {
    key: 'abu_batu',
    label: 'ABU BATU',
    qtyField: 'abu_batu_qty',
    priceField: 'abu_batu_price',
    headerClass: 'bg-orange-500 text-white',
    cardClass: 'border-orange-500/40 bg-orange-500/5',
    badgeText: 'text-orange-700 dark:text-orange-300',
  },
  {
    key: 'medium',
    label: 'MEDIUM',
    qtyField: 'medium_qty',
    priceField: 'medium_price',
    headerClass: 'bg-red-500 text-white',
    cardClass: 'border-red-500/40 bg-red-500/5',
    badgeText: 'text-red-700 dark:text-red-300',
  },
  {
    key: 'split12',
    label: '(1-2)',
    qtyField: 'split12_qty',
    priceField: 'split12_price',
    headerClass: 'bg-emerald-600 text-white',
    cardClass: 'border-emerald-600/40 bg-emerald-500/5',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'split11',
    label: '(1-1)',
    qtyField: 'split11_qty',
    priceField: 'split11_price',
    headerClass: 'bg-sky-500 text-slate-950',
    cardClass: 'border-sky-500/40 bg-sky-500/5',
    badgeText: 'text-sky-700 dark:text-sky-300',
  },
];

export default function DeliveriesPage() {
  const { companySettings } = useApp();

  const [filterMode, setFilterMode] = useState('all'); // 'month' | 'range' | 'all'
  const [selectedMonth, setSelectedMonth] = useState('2026-08');
  const [startDate, setStartDate] = useState('2026-08-01');
  const [endDate, setEndDate] = useState('2026-08-31');
  const [filterMaterial, setFilterMaterial] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'matrix'

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total_trips: 0,
    abu_batu_qty: 0,
    abu_batu_total: 0,
    medium_qty: 0,
    medium_total: 0,
    split12_qty: 0,
    split12_total: 0,
    split11_qty: 0,
    split11_total: 0,
    total_qty: 0,
    grand_total: 0,
  });

  const [fleetVehicles, setFleetVehicles] = useState([]);
  const [fleetDrivers, setFleetDrivers] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMonth, setImportMonth] = useState('2026-08');
  const [importing, setImporting] = useState(false);

  const activePeriodLabel =
    filterMode === 'range'
      ? startDate && endDate
        ? startDate === endDate
          ? startDate
          : `${startDate} s/d ${endDate}`
        : startDate
        ? `Mulai ${startDate}`
        : endDate
        ? `s/d ${endDate}`
        : 'Semua Periode'
      : filterMode === 'month' && selectedMonth
      ? selectedMonth
      : 'Semua Periode';

  const activePeriodSlug =
    filterMode === 'range'
      ? `${startDate || 'awal'}_sd_${endDate || 'akhir'}`
      : filterMode === 'month' && selectedMonth
      ? selectedMonth
      : 'semua';

  const loadDeliveries = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filterMode === 'range') {
        if (startDate) params.set('start_date', startDate);
        if (endDate) params.set('end_date', endDate);
      } else if (filterMode === 'month' && selectedMonth) {
        params.set('month', selectedMonth);
      }
      if (filterMaterial) params.set('material', filterMaterial);
      if (search) params.set('q', search);

      const data = await apiFetch(`/api/deliveries?${params.toString()}`);
      if (data) {
        setItems(data.items || []);
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      // handled
    }
  }, [filterMode, selectedMonth, startDate, endDate, filterMaterial, search]);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  useEffect(() => {
    (async () => {
      try {
        const flt = await apiFetch('/api/fleet', { notifyError: false });
        if (flt) {
          setFleetVehicles(flt.vehicles || []);
          setFleetDrivers(flt.drivers || []);
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  const openCreate = () => {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM,
      delivery_date:
        filterMode === 'range' && startDate
          ? startDate
          : filterMode === 'month' && selectedMonth
          ? `${selectedMonth}-01`
          : todayISO(),
    });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setForm({
      delivery_date: item.delivery_date || todayISO(),
      description: item.description || '',
      plate_number: item.plate_number || '',
      unit: item.unit || 'TON',
      abu_batu_qty: item.abu_batu_qty > 0 ? String(item.abu_batu_qty).replace('.', ',') : '',
      abu_batu_price: item.abu_batu_price > 0 ? String(item.abu_batu_price) : '',
      medium_qty: item.medium_qty > 0 ? String(item.medium_qty).replace('.', ',') : '',
      medium_price: item.medium_price > 0 ? String(item.medium_price) : '',
      split12_qty: item.split12_qty > 0 ? String(item.split12_qty).replace('.', ',') : '',
      split12_price: item.split12_price > 0 ? String(item.split12_price) : '',
      split11_qty: item.split11_qty > 0 ? String(item.split11_qty).replace('.', ',') : '',
      split11_price: item.split11_price > 0 ? String(item.split11_price) : '',
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const calcTotal = (qtyStr, priceStr) => Math.round(parseQtyInput(qtyStr) * parseDecimalID(priceStr));

  const liveAbuTotal = calcTotal(form.abu_batu_qty, form.abu_batu_price);
  const liveMedTotal = calcTotal(form.medium_qty, form.medium_price);
  const liveS12Total = calcTotal(form.split12_qty, form.split12_price);
  const liveS11Total = calcTotal(form.split11_qty, form.split11_price);
  const liveGrandTotal = liveAbuTotal + liveMedTotal + liveS12Total + liveS11Total;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.description.trim()) {
      notifyAlert('error', 'Keterangan (contoh: AMP - Dani) wajib diisi.', 'Validasi');
      return;
    }
    const payload = {
      delivery_date: form.delivery_date || todayISO(),
      description: form.description.trim(),
      plate_number: form.plate_number.trim().toUpperCase(),
      unit: (form.unit || 'TON').trim().toUpperCase(),
      abu_batu_qty: parseQtyInput(form.abu_batu_qty),
      abu_batu_price: parseDecimalID(form.abu_batu_price),
      abu_batu_total: liveAbuTotal,
      medium_qty: parseQtyInput(form.medium_qty),
      medium_price: parseDecimalID(form.medium_price),
      medium_total: liveMedTotal,
      split12_qty: parseQtyInput(form.split12_qty),
      split12_price: parseDecimalID(form.split12_price),
      split12_total: liveS12Total,
      split11_qty: parseQtyInput(form.split11_qty),
      split11_price: parseDecimalID(form.split11_price),
      split11_total: liveS11Total,
      notes: form.notes.trim(),
    };

    if (
      payload.abu_batu_qty <= 0 &&
      payload.medium_qty <= 0 &&
      payload.split12_qty <= 0 &&
      payload.split11_qty <= 0
    ) {
      notifyAlert('error', 'Isi minimal satu QTT material (Abu Batu, Medium, 1-2, atau 1-1).', 'Validasi');
      return;
    }

    setSubmitting(true);
    try {
      if (editingItem) {
        await apiFetch(`/api/deliveries/${editingItem.id}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Pengiriman Diperbarui',
        });
      } else {
        await apiFetch('/api/deliveries', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'Pengiriman Tercatat',
        });
      }
      setModalOpen(false);
      setEditingItem(null);
      await loadDeliveries();
    } catch {
      // handled
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Yakin ingin menghapus catatan pengiriman ini?')) return;
    try {
      await apiFetch(`/api/deliveries/${id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Data Dihapus',
      });
      await loadDeliveries();
    } catch {
      // handled
    }
  };

  const parsedImport = parseDeliveryPaste(importText, importMonth);

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    if (parsedImport.length === 0) {
      notifyAlert('error', 'Tidak ada baris pengiriman valid yang terbaca.', 'Impor Data Pengiriman');
      return;
    }
    setImporting(true);
    try {
      await apiFetch('/api/deliveries/import', {
        method: 'POST',
        body: { rows: parsedImport },
        notifySuccess: true,
        successTitle: 'Impor Pengiriman Berhasil',
      });
      setImportOpen(false);
      setImportText('');
      await loadDeliveries();
    } catch {
      // handled
    } finally {
      setImporting(false);
    }
  };

  const handleImportFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ''));
    reader.readAsText(f, 'utf-8');
  };

  const exportCSV = () => {
    const headers = [
      'NO',
      'TANGGAL',
      'KETERANGAN',
      'PLAT',
      'UNIT',
      'ABU_BATU_QTT',
      'ABU_BATU_SATUAN',
      'ABU_BATU_JUMLAH',
      'MEDIUM_QTT',
      'MEDIUM_SATUAN',
      'MEDIUM_JUMLAH',
      'SPLIT_1_2_QTT',
      'SPLIT_1_2_SATUAN',
      'SPLIT_1_2_JUMLAH',
      'SPLIT_1_1_QTT',
      'SPLIT_1_1_SATUAN',
      'SPLIT_1_1_JUMLAH',
      'GRAND_TOTAL',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = items.map((r) => [
      r.row_no,
      r.delivery_date,
      esc(r.description),
      esc(r.plate_number),
      esc(r.unit),
      r.abu_batu_qty || 0,
      r.abu_batu_price || 0,
      r.abu_batu_total || 0,
      r.medium_qty || 0,
      r.medium_price || 0,
      r.medium_total || 0,
      r.split12_qty || 0,
      r.split12_price || 0,
      r.split12_total || 0,
      r.split11_qty || 0,
      r.split11_price || 0,
      r.split11_total || 0,
      r.grand_total || 0,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-pengiriman-${activePeriodSlug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'File CSV data pengiriman berhasil diunduh!', 'Ekspor CSV');
  };

  return (
    <ProtectedPage menuId="deliveries">
      <div className="space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <ClipboardList className="h-6 w-6 text-primary" />
              Data Pengiriman Material
            </h1>
            <p className="text-sm text-muted-foreground">
              Catatan lengkap pengiriman per plat nomor, unit (M3 / TON), dan 4 jenis material: Abu Batu, Medium, (1-2),
              dan (1-1).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Impor Excel / TSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                printDeliveryReportPDF({
                  companySettings,
                  items,
                  summary,
                  periodLabel: activePeriodLabel,
                })
              }
            >
              <Printer className="h-4 w-4" />
              Cetak PDF
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Catat Pengiriman
            </Button>
          </div>
        </div>

        {/* Period Filter Bar */}
        <Card>
          <CardContent className="p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground mr-1">
                  <Calendar className="h-4 w-4 text-primary" />
                  Filter Periode:
                </div>
                <div className="inline-flex rounded-xl border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setFilterMode('month')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      filterMode === 'month'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Per Bulan
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('range')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      filterMode === 'range'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Periode Tanggal
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      filterMode === 'all'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Semua Periode
                  </button>
                </div>
              </div>
              <div className="text-xs font-semibold text-muted-foreground tabular-nums">
                Periode: <strong className="text-foreground">{activePeriodLabel}</strong> &bull; {items.length} ritase
              </div>
            </div>

            {filterMode === 'month' && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t">
                <span className="text-xs font-semibold text-muted-foreground">Pilih Bulan:</span>
                <Input
                  type="month"
                  className="w-44 h-9"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                />
                <Button
                  size="sm"
                  variant={selectedMonth === '2026-08' ? 'default' : 'outline'}
                  onClick={() => setSelectedMonth('2026-08')}
                >
                  Agustus 2026
                </Button>
                <Button size="sm" variant="outline" onClick={() => setSelectedMonth(todayISO().slice(0, 7))}>
                  Bulan Ini
                </Button>
              </div>
            )}

            {filterMode === 'range' && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t">
                <span className="text-xs font-semibold text-muted-foreground">Dari:</span>
                <Input
                  type="date"
                  className="w-40 h-9"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <span className="text-xs font-semibold text-muted-foreground">s/d</span>
                <Input
                  type="date"
                  className="w-40 h-9"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    const d = todayISO();
                    setStartDate(d);
                    setEndDate(d);
                  }}
                >
                  Hari Ini
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="border-t-4 border-t-primary">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase">Total Nilai Pengiriman</CardDescription>
              <CardTitle className="text-lg font-extrabold tabular-nums">
                {formatRupiah(summary.grand_total)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
              {summary.total_trips} ritase &bull; {formatNumberID(summary.total_qty)} total QTT
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-orange-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase text-orange-700 dark:text-orange-300">
                ABU BATU
              </CardDescription>
              <CardTitle className="text-lg font-extrabold tabular-nums">
                {formatRupiah(summary.abu_batu_total)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
              QTT: <strong>{formatNumberID(summary.abu_batu_qty)}</strong>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-red-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase text-red-700 dark:text-red-300">
                MEDIUM
              </CardDescription>
              <CardTitle className="text-lg font-extrabold tabular-nums">
                {formatRupiah(summary.medium_total)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
              QTT: <strong>{formatNumberID(summary.medium_qty)}</strong>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-emerald-600">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                MATERIAL (1-2)
              </CardDescription>
              <CardTitle className="text-lg font-extrabold tabular-nums">
                {formatRupiah(summary.split12_total)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
              QTT: <strong>{formatNumberID(summary.split12_qty)}</strong>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-sky-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300">
                MATERIAL (1-1)
              </CardDescription>
              <CardTitle className="text-lg font-extrabold tabular-nums">
                {formatRupiah(summary.split11_total)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
              QTT: <strong>{formatNumberID(summary.split11_qty)}</strong>
            </CardContent>
          </Card>
        </div>

        {/* Search & Material Filter + Professional Delivery List */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative max-w-xs flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9 h-9 bg-background"
                  placeholder="Cari keterangan, driver, plat nomor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="flex h-9 rounded-xl border border-input bg-background px-3 py-1.5 text-xs font-semibold"
                value={filterMaterial}
                onChange={(e) => setFilterMaterial(e.target.value)}
              >
                <option value="">Semua Jenis Material</option>
                <option value="ABU_BATU">ABU BATU</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="SPLIT_12">Material (1-2)</option>
                <option value="SPLIT_11">Material (1-1)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    viewMode === 'list'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  Ringkas
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('matrix')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    viewMode === 'matrix'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Matriks 4 Material
                </button>
              </div>
            </div>
          </div>

          <CardContent className="p-0">
            {viewMode === 'list' ? (
              /* MODERN ENTERPRISE LIST TABLE (DEFAULT) */
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/35 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <th className="w-12 px-4 py-3 text-center">No</th>
                      <th className="px-4 py-3 text-left">Pengiriman &amp; Tanggal</th>
                      <th className="px-4 py-3 text-left">Armada &amp; Unit</th>
                      <th className="px-4 py-3 text-left">Rincian Material</th>
                      <th className="px-4 py-3 text-right">Total QTT</th>
                      <th className="px-4 py-3 text-right">Total Nilai</th>
                      <th className="w-24 px-4 py-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-6 py-14 text-center">
                          <div className="mx-auto max-w-sm space-y-2">
                            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                              <ClipboardList className="h-5 w-5" />
                            </div>
                            <div className="text-sm font-bold">Belum ada data pengiriman</div>
                            <p className="text-xs text-muted-foreground">
                              Klik <strong>+ Catat Pengiriman</strong> atau <strong>Impor Excel / TSV</strong> untuk
                              menambahkan catatan pengiriman pada periode ini.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      items.map((r) => {
                        const rowTotalQty =
                          Number(r.abu_batu_qty || 0) +
                          Number(r.medium_qty || 0) +
                          Number(r.split12_qty || 0) +
                          Number(r.split11_qty || 0);

                        const rowMaterials = [
                          r.abu_batu_qty > 0 || r.abu_batu_total > 0
                            ? {
                                label: 'ABU BATU',
                                qty: r.abu_batu_qty,
                                price: r.abu_batu_price,
                                total: r.abu_batu_total,
                                dot: 'bg-amber-500',
                                pill: 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300',
                              }
                            : null,
                          r.medium_qty > 0 || r.medium_total > 0
                            ? {
                                label: 'MEDIUM',
                                qty: r.medium_qty,
                                price: r.medium_price,
                                total: r.medium_total,
                                dot: 'bg-rose-500',
                                pill: 'border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-300',
                              }
                            : null,
                          r.split12_qty > 0 || r.split12_total > 0
                            ? {
                                label: '(1-2)',
                                qty: r.split12_qty,
                                price: r.split12_price,
                                total: r.split12_total,
                                dot: 'bg-emerald-500',
                                pill: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
                              }
                            : null,
                          r.split11_qty > 0 || r.split11_total > 0
                            ? {
                                label: '(1-1)',
                                qty: r.split11_qty,
                                price: r.split11_price,
                                total: r.split11_total,
                                dot: 'bg-sky-500',
                                pill: 'border-sky-500/25 bg-sky-500/10 text-sky-800 dark:text-sky-300',
                              }
                            : null,
                        ].filter(Boolean);

                        return (
                          <tr key={r.id} className="group hover:bg-muted/30 transition-colors">
                            <td className="px-4 py-3.5 text-center font-mono text-xs text-muted-foreground tabular-nums">
                              {r.row_no}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-foreground">{r.description}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Calendar className="h-3 w-3" />
                                  {formatDateID(r.delivery_date)}
                                </span>
                                {r.notes && (
                                  <span className="truncate max-w-[220px] text-[11px] italic">&bull; {r.notes}</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-2.5 py-1 font-mono text-xs font-extrabold tracking-wide text-slate-800 dark:text-slate-100">
                                  <Truck className="h-3.5 w-3.5 text-primary" />
                                  {r.plate_number || 'Tanpa Plat'}
                                </span>
                                <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  {r.unit || 'TON'}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-col gap-1.5">
                                {rowMaterials.map((m) => (
                                  <div
                                    key={m.label}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/80 px-2.5 py-1.5 text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${m.pill}`}
                                      >
                                        <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
                                        {m.label}
                                      </span>
                                      <span className="font-semibold tabular-nums text-foreground">
                                        {formatNumberID(m.qty)} {r.unit || 'TON'}
                                      </span>
                                      {m.price > 0 && (
                                        <span className="text-[11px] text-muted-foreground tabular-nums">
                                          &times; {formatRupiah(m.price)}
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-bold tabular-nums text-foreground">
                                      {formatRupiah(m.total)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="font-bold tabular-nums">{formatNumberID(rowTotalQty)}</div>
                              <div className="text-[10px] font-semibold uppercase text-muted-foreground">
                                {r.unit || 'TON'}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {formatRupiah(r.grand_total)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-lg hover:bg-primary/10 hover:text-primary"
                                  onClick={() => openEdit(r)}
                                  title="Edit catatan pengiriman"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10"
                                  onClick={() => handleDelete(r.id)}
                                  title="Hapus"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>

                {items.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/35 px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground tabular-nums">
                      <span>
                        Total Ritase: <strong className="text-foreground">{items.length}</strong>
                      </span>
                      <span>&bull;</span>
                      <span>
                        Total QTT: <strong className="text-foreground">{formatNumberID(summary.total_qty)}</strong>
                      </span>
                      {summary.abu_batu_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          Abu Batu: <strong className="text-foreground">{formatNumberID(summary.abu_batu_qty)}</strong>
                        </span>
                      )}
                      {summary.medium_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                          Medium: <strong className="text-foreground">{formatNumberID(summary.medium_qty)}</strong>
                        </span>
                      )}
                      {summary.split12_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          (1-2): <strong className="text-foreground">{formatNumberID(summary.split12_qty)}</strong>
                        </span>
                      )}
                      {summary.split11_total > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-sky-500" />
                          (1-1): <strong className="text-foreground">{formatNumberID(summary.split11_qty)}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Grand Total:
                      </span>
                      <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatRupiah(summary.grand_total)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* SLEEK EXECUTIVE MATRIX TABLE (4 MATERIALS SIDE-BY-SIDE, MODERN SLATE DESIGN) */
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 shadow-sm">
                    <tr className="text-[11px] font-bold uppercase tracking-wider">
                      <th
                        rowSpan={2}
                        className="w-10 border-b border-r border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-2.5 py-3 text-center align-middle text-white"
                      >
                        No
                      </th>
                      <th
                        rowSpan={2}
                        className="border-b border-r border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-3 py-3 text-left align-middle text-white whitespace-nowrap"
                      >
                        Tanggal
                      </th>
                      <th
                        rowSpan={2}
                        className="min-w-[155px] border-b border-r border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-3 py-3 text-left align-middle text-white"
                      >
                        Keterangan
                      </th>
                      <th
                        rowSpan={2}
                        className="border-b border-r border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-3 py-3 text-center align-middle text-white whitespace-nowrap"
                      >
                        Plat
                      </th>
                      <th
                        rowSpan={2}
                        className="border-b border-r border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-2.5 py-3 text-center align-middle text-white whitespace-nowrap"
                      >
                        Unit
                      </th>
                      <th
                        colSpan={3}
                        className="border-b border-r border-slate-700/70 border-t-[3px] border-t-amber-400 bg-slate-900 dark:bg-slate-950 px-2.5 py-2 text-center text-amber-300"
                      >
                        Abu Batu
                      </th>
                      <th
                        colSpan={3}
                        className="border-b border-r border-slate-700/70 border-t-[3px] border-t-rose-400 bg-slate-900 dark:bg-slate-950 px-2.5 py-2 text-center text-rose-300"
                      >
                        Medium
                      </th>
                      <th
                        colSpan={3}
                        className="border-b border-r border-slate-700/70 border-t-[3px] border-t-emerald-400 bg-slate-900 dark:bg-slate-950 px-2.5 py-2 text-center text-emerald-300"
                      >
                        Material (1-2)
                      </th>
                      <th
                        colSpan={3}
                        className="border-b border-r border-slate-700/70 border-t-[3px] border-t-sky-400 bg-slate-900 dark:bg-slate-950 px-2.5 py-2 text-center text-sky-300"
                      >
                        Material (1-1)
                      </th>
                      <th
                        rowSpan={2}
                        className="border-b border-slate-700/70 bg-slate-900 dark:bg-slate-950 px-2.5 py-3 text-center align-middle text-white whitespace-nowrap"
                      >
                        Aksi
                      </th>
                    </tr>
                    <tr className="text-[10px] font-bold uppercase tracking-wider">
                      <th className="border-b border-l border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        QTT
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        Satuan
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-900 dark:text-white">
                        Jumlah
                      </th>

                      <th className="border-b border-l border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        QTT
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        Satuan
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-900 dark:text-white">
                        Jumlah
                      </th>

                      <th className="border-b border-l border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        QTT
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        Satuan
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-900 dark:text-white">
                        Jumlah
                      </th>

                      <th className="border-b border-l border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        QTT
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-600 dark:text-slate-300">
                        Satuan
                      </th>
                      <th className="border-b border-border bg-slate-100 dark:bg-slate-800 px-2.5 py-2 text-right text-slate-900 dark:text-white">
                        Jumlah
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={18} className="px-4 py-12 text-center text-muted-foreground">
                          Belum ada catatan pengiriman pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      items.map((r) => (
                        <tr key={r.id} className="hover:bg-muted/35 transition-colors">
                          <td className="px-2.5 py-2.5 text-center font-mono text-muted-foreground tabular-nums">
                            {r.row_no}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-muted-foreground">
                            {r.delivery_date}
                          </td>
                          <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                            <div>{r.description}</div>
                            {r.notes && <div className="text-[10px] font-normal text-muted-foreground">{r.notes}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span className="rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-[11px] font-bold">
                              {r.plate_number || '—'}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-muted-foreground whitespace-nowrap">
                            {r.unit || 'TON'}
                          </td>

                          {/* ABU BATU */}
                          <td className="border-l border-border/50 px-2 py-2.5 text-right tabular-nums">
                            {r.abu_batu_qty > 0 ? formatNumberID(r.abu_batu_qty) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-muted-foreground">
                            {r.abu_batu_price > 0 ? formatRupiah(r.abu_batu_price) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                            {r.abu_batu_total > 0 ? (
                              <span className="text-amber-700 dark:text-amber-300">{formatRupiah(r.abu_batu_total)}</span>
                            ) : (
                              <span className="text-muted-foreground/40 font-normal">—</span>
                            )}
                          </td>

                          {/* MEDIUM */}
                          <td className="border-l border-border/50 px-2 py-2.5 text-right tabular-nums">
                            {r.medium_qty > 0 ? formatNumberID(r.medium_qty) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-muted-foreground">
                            {r.medium_price > 0 ? formatRupiah(r.medium_price) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                            {r.medium_total > 0 ? (
                              <span className="text-rose-700 dark:text-rose-300">{formatRupiah(r.medium_total)}</span>
                            ) : (
                              <span className="text-muted-foreground/40 font-normal">—</span>
                            )}
                          </td>

                          {/* (1-2) */}
                          <td className="border-l border-border/50 px-2 py-2.5 text-right tabular-nums">
                            {r.split12_qty > 0 ? formatNumberID(r.split12_qty) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-muted-foreground">
                            {r.split12_price > 0 ? formatRupiah(r.split12_price) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                            {r.split12_total > 0 ? (
                              <span className="text-emerald-700 dark:text-emerald-300">{formatRupiah(r.split12_total)}</span>
                            ) : (
                              <span className="text-muted-foreground/40 font-normal">—</span>
                            )}
                          </td>

                          {/* (1-1) */}
                          <td className="border-l border-border/50 px-2 py-2.5 text-right tabular-nums">
                            {r.split11_qty > 0 ? formatNumberID(r.split11_qty) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-muted-foreground">
                            {r.split11_price > 0 ? formatRupiah(r.split11_price) : <span className="text-muted-foreground/40">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                            {r.split11_total > 0 ? (
                              <span className="text-sky-700 dark:text-sky-300">{formatRupiah(r.split11_total)}</span>
                            ) : (
                              <span className="text-muted-foreground/40 font-normal">—</span>
                            )}
                          </td>

                          <td className="border-l border-border/50 px-2 py-2 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => openEdit(r)}
                                title="Edit catatan pengiriman"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                onClick={() => handleDelete(r.id)}
                                title="Hapus"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}

                    {items.length > 0 && (
                      <tr className="border-t-2 bg-muted/60 font-extrabold">
                        <td colSpan={5} className="px-3 py-2.5 text-right text-[11px] uppercase tracking-wider">
                          Total ({items.length} Ritase)
                        </td>
                        <td className="border-l border-border/60 px-2 py-2.5 text-right tabular-nums">
                          {formatNumberID(summary.abu_batu_qty)}
                        </td>
                        <td className="px-2 py-2.5" />
                        <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                          {formatRupiah(summary.abu_batu_total)}
                        </td>
                        <td className="border-l border-border/60 px-2 py-2.5 text-right tabular-nums">
                          {formatNumberID(summary.medium_qty)}
                        </td>
                        <td className="px-2 py-2.5" />
                        <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-rose-700 dark:text-rose-300">
                          {formatRupiah(summary.medium_total)}
                        </td>
                        <td className="border-l border-border/60 px-2 py-2.5 text-right tabular-nums">
                          {formatNumberID(summary.split12_qty)}
                        </td>
                        <td className="px-2 py-2.5" />
                        <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                          {formatRupiah(summary.split12_total)}
                        </td>
                        <td className="border-l border-border/60 px-2 py-2.5 text-right tabular-nums">
                          {formatNumberID(summary.split11_qty)}
                        </td>
                        <td className="px-2 py-2.5" />
                        <td className="px-2 py-2.5 text-right tabular-nums whitespace-nowrap text-sky-700 dark:text-sky-300">
                          {formatRupiah(summary.split11_total)}
                        </td>
                        <td className="border-l border-border/60 px-2 py-2.5" />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create / Edit Delivery Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit Catatan Pengiriman' : 'Catat Data Pengiriman Baru'}</DialogTitle>
            <DialogDescription>
              Isi tanggal, keterangan (tujuan &amp; driver), plat nomor, unit (M3/TON), lalu masukkan QTT &amp; harga
              satuan pada jenis material yang dikirim.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Tanggal *</Label>
                <Input
                  type="date"
                  value={form.delivery_date}
                  onChange={(e) => setForm({ ...form, delivery_date: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5 lg:col-span-2">
                <Label>Keterangan (Tujuan - Driver) *</Label>
                <Input
                  placeholder="Contoh: AMP - Dani / BATCHING - Rahman"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit (M3 / TON)</Label>
                <Input
                  list="delivery-unit-list"
                  placeholder="TON"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                />
                <datalist id="delivery-unit-list">
                  <option value="TON" />
                  <option value="M3" />
                  <option value="RIT" />
                  <option value="KG" />
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Plat Nomor (NOPOL)</Label>
                <Input
                  list="fleet-plate-list"
                  placeholder="Contoh: KB 8639 GP / N 9411 UZ"
                  className="font-mono uppercase"
                  value={form.plate_number}
                  onChange={(e) => setForm({ ...form, plate_number: e.target.value })}
                />
                <datalist id="fleet-plate-list">
                  {fleetVehicles
                    .filter((v) => v.plate_number)
                    .map((v) => (
                      <option key={v.id} value={v.plate_number}>
                        {v.name} {v.current_driver_name ? `(${v.current_driver_name})` : ''}
                      </option>
                    ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>Catatan Tambahan (Opsional)</Label>
                <Input
                  placeholder="No. surat jalan / timbangan / catatan lain"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>

            {fleetDrivers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-muted-foreground">Pilih cepat driver:</span>
                {fleetDrivers.slice(0, 8).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        description: prev.description.includes(' - ')
                          ? `${prev.description.split(' - ')[0]} - ${d.full_name}`
                          : `AMP - ${d.full_name}`,
                        plate_number: prev.plate_number || d.current_vehicle_plate || '',
                      }))
                    }
                    className="rounded-md border px-2 py-0.5 font-semibold hover:bg-muted transition"
                  >
                    {d.full_name}
                  </button>
                ))}
              </div>
            )}

            {/* 4 Material Input Cards */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-extrabold uppercase tracking-wide">
                  Jenis Material (Isi yang dikirim, bisa 1 atau lebih)
                </Label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      abu_batu_price: prev.abu_batu_price || '85000',
                      medium_price: prev.medium_price || '85000',
                      split12_price: prev.split12_price || '85000',
                      split11_price: prev.split11_price || '85000',
                    }))
                  }
                  className="text-[11px] font-bold text-primary hover:underline"
                >
                  Isi Default Satuan Rp85.000
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MATERIAL_CONFIG.map((m) => {
                  const rowTotal = calcTotal(form[m.qtyField], form[m.priceField]);
                  return (
                    <div key={m.key} className={`rounded-xl border p-3 space-y-2.5 ${m.cardClass}`}>
                      <div className="flex items-center justify-between">
                        <span className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${m.headerClass}`}>
                          {m.label}
                        </span>
                        <span className={`text-xs font-extrabold tabular-nums ${m.badgeText}`}>
                          Jumlah: {rowTotal > 0 ? formatRupiah(rowTotal) : 'Rp -'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[11px]">QTT ({form.unit || 'TON'})</Label>
                          <Input
                            placeholder="Contoh: 13,75"
                            className="h-9 tabular-nums bg-background"
                            value={form[m.qtyField]}
                            onChange={(e) => {
                              const nextQty = e.target.value;
                              setForm((prev) => ({
                                ...prev,
                                [m.qtyField]: nextQty,
                                [m.priceField]:
                                  nextQty.trim() && !prev[m.priceField] ? '85000' : prev[m.priceField],
                              }));
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Satuan (Rp)</Label>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="85000"
                            className="h-9 tabular-nums bg-background"
                            value={form[m.priceField]}
                            onChange={(e) => setForm({ ...form, [m.priceField]: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border bg-muted/50 px-4 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Total Nilai Baris Ini
              </span>
              <span className="text-lg font-extrabold text-primary tabular-nums">{formatRupiah(liveGrandTotal)}</span>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Catatan Pengiriman'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import Excel / TSV Modal */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Impor Data Pengiriman dari Excel / TSV</DialogTitle>
            <DialogDescription>
              Salin langsung baris dari Excel (kolom NO, TANGGAL, KETERANGAN, PLAT, UNIT, ABU BATU [QTT, SATUAN, JUMLAH],
              MEDIUM, (1-2), (1-1)) lalu tempel di bawah. Tanggal kosong akan otomatis mengikuti baris di atasnya.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Bulan Default Impor</Label>
                <Input type="month" value={importMonth} onChange={(e) => setImportMonth(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Upload File (.txt / .tsv)</Label>
                <Input type="file" accept=".txt,.tsv" onChange={handleImportFile} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tempel Tabel dari Excel di Sini</Label>
              <textarea
                rows={7}
                className="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs"
                placeholder={'1\t01-Aug-24\tAMP - Dani\tKB 8639 GP\tTON\t13,75\t85000\t1168750'}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
            </div>
            <div className="rounded-xl border bg-muted/40 px-3 py-2 text-xs font-semibold">
              Terdeteksi: <span className="text-primary">{parsedImport.length} baris pengiriman valid</span> siap
              diimpor.
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={importing || parsedImport.length === 0}>
                <FileSpreadsheet className="h-4 w-4" />
                {importing ? 'Mengimpor...' : `Impor ${parsedImport.length} Baris`}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
