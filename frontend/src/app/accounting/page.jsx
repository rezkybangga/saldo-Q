'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  Printer,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatRupiah, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

function parseRupiahNumber(str) {
  if (!str || str === '-') return 0;
  const cleaned = String(str).replace(/Rp/gi, '').replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function normalizeImportedDate(rawDate, defaultMonth = '2026-08') {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/]([A-Za-z]{3})[-/](\d{2,4})$/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const [yr, mo] = defaultMonth.split('-');
    return `${yr}-${mo}-${day}`;
  }
  return `${defaultMonth}-01`;
}

function parseTableTextToRows(text, defaultMonth = '2026-08') {
  const lines = String(text || '').split(/\r?\n/);
  const parsed = [];
  let currentDate = `${defaultMonth}-01`;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('+')) continue;

    let cols = [];
    if (line.startsWith('|')) {
      cols = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
    } else if (rawLine.includes('\t')) {
      cols = rawLine.split('\t').map((c) => c.trim());
    } else {
      continue;
    }

    if (cols.length < 7) continue;
    const upperJoin = cols.join(' ').toUpperCase();
    if (upperJoin.includes('KETERANGAN') && upperJoin.includes('PEMASUKAN')) continue;
    if ((cols[2] || '').toUpperCase().startsWith('TOTAL')) continue;

    // 8 columns: NO | TANGGAL | KETERANGAN | QTY | SATUAN | PEMASUKAN | PENGELUARAN | JUMLAH
    const tgl = cols[1] || '';
    const ket = cols[2] || '';
    if (!ket) continue;
    if (tgl && tgl !== '-') {
      currentDate = normalizeImportedDate(tgl, defaultMonth);
    }

    const qtyText = cols[3] && cols[3] !== '-' ? cols[3] : '';
    const unitText = cols[4] && cols[4] !== '-' ? cols[4] : '';
    const incVal = parseRupiahNumber(cols[5]);
    const expVal = parseRupiahNumber(cols[6]);
    const jmlVal = parseRupiahNumber(cols[7] || '');

    let txType = 'EXPENSE';
    let amount = expVal;
    if (ket.toUpperCase() === 'SALDO' && incVal === 0 && expVal === 0 && jmlVal > 0) {
      txType = 'OPENING_BALANCE';
      amount = jmlVal;
    } else if (incVal > 0) {
      txType = 'INCOME';
      amount = incVal;
    }

    if (amount <= 0) continue;

    parsed.push({
      tx_date: currentDate,
      tx_type: txType,
      description: ket,
      qty_text: qtyText,
      unit_price_text: unitText,
      amount,
      reference: cols[0] ? `Import-No.${cols[0]}` : '',
    });
  }
  return parsed;
}

export default function AccountingPage() {
  const { txRefreshCounter, companySettings } = useApp();
  const [tab, setTab] = useState('transactions');
  const [selectedMonth, setSelectedMonth] = useState('2026-08');
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [summary, setSummary] = useState({
    opening_balance: 0,
    total_income: 0,
    total_expense: 0,
    net_profit: 0,
    cash_balance: 0,
  });
  const [taxReport, setTaxReport] = useState(null);
  const [includePKP, setIncludePKP] = useState(false);

  const [filterType, setFilterType] = useState('');
  const [filterTaxCat, setFilterTaxCat] = useState('');
  const [search, setSearch] = useState('');
  const [rowLimit, setRowLimit] = useState('ALL');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState('INCOME');
  const [editingTx, setEditingTx] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMonth, setImportMonth] = useState('2026-08');
  const [importing, setImporting] = useState(false);

  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accForm, setAccForm] = useState({ code: '', name: '', type: 'EXPENSE', description: '' });

  const loadAll = useCallback(async () => {
    try {
      const mParam = selectedMonth ? `month=${encodeURIComponent(selectedMonth)}` : '';
      const txParams = new URLSearchParams();
      if (selectedMonth) txParams.set('month', selectedMonth);
      if (filterType) txParams.set('tx_type', filterType);
      if (filterTaxCat) txParams.set('tax_category', filterTaxCat);
      if (search) txParams.set('q', search);

      const [sumData, accData, txData, taxData] = await Promise.all([
        apiFetch(`/api/accounting/summary${mParam ? '?' + mParam : ''}`),
        apiFetch(`/api/accounts${mParam ? '?' + mParam : ''}`),
        apiFetch(`/api/transactions?${txParams.toString()}`),
        apiFetch(`/api/accounting/tax-report?month=${encodeURIComponent(selectedMonth || '2026-08')}`),
      ]);
      if (sumData) setSummary(sumData);
      setAccounts(accData || []);
      setTransactions(txData || []);
      setTaxReport(taxData || null);
    } catch {
      // handled
    }
  }, [selectedMonth, filterType, filterTaxCat, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll, txRefreshCounter]);

  const openCreateModal = (type) => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalOpen(true);
  };

  const openEditModal = (tx) => {
    setEditingTx(tx);
    setTxModalType(tx.tx_type);
    setTxModalOpen(true);
  };

  const deleteTransaction = async (id) => {
    if (!confirm('Yakin ingin menghapus transaksi ini?')) return;
    try {
      await apiFetch(`/api/transactions/${id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Transaksi Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const handleImportFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ''));
    reader.readAsText(f, 'utf-8');
  };

  const parsedImportPreview = parseTableTextToRows(importText, importMonth || '2026-08');

  const submitImport = async (e) => {
    e.preventDefault();
    if (parsedImportPreview.length === 0) {
      notifyAlert('error', 'Tidak ada baris transaksi valid yang terbaca dari teks/file.', 'Impor TXT');
      return;
    }
    setImporting(true);
    try {
      await apiFetch('/api/transactions/import', {
        method: 'POST',
        body: { rows: parsedImportPreview },
        notifySuccess: true,
        successTitle: 'Impor Berhasil',
      });
      setImportModalOpen(false);
      setImportText('');
      if (importMonth) setSelectedMonth(importMonth);
      await loadAll();
    } catch {
      // handled
    } finally {
      setImporting(false);
    }
  };

  const saveAccount = async (e) => {
    e.preventDefault();
    if (!accForm.code.trim() || !accForm.name.trim()) {
      notifyAlert('error', 'Kode dan nama akun perkiraan wajib diisi.', 'Validasi Akun');
      return;
    }
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: accForm,
        notifySuccess: true,
        successTitle: 'Akun Ditambahkan',
      });
      setAccModalOpen(false);
      setAccForm({ code: '', name: '', type: 'EXPENSE', description: '' });
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteAccount = async (id) => {
    if (!confirm('Hapus akun perkiraan ini?')) return;
    try {
      await apiFetch(`/api/accounts/${id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Akun Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const exportCSV = () => {
    const headers = ['NO', 'TANGGAL', 'KETERANGAN', 'QTY', 'SATUAN', 'PEMASUKAN', 'PENGELUARAN', 'JUMLAH', 'KATEGORI_PAJAK'];
    const rows = transactions.map((t) => [
      t.row_no,
      t.tx_date,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${(t.qty_text || '-').replace(/"/g, '""')}"`,
      `"${(t.unit_price_text || '-').replace(/"/g, '""')}"`,
      t.tx_type === 'INCOME' ? t.amount : 0,
      t.tx_type === 'EXPENSE' ? t.amount : 0,
      t.running_balance,
      t.tax_category || '-',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-pajak-akuntansi-${selectedMonth || 'semua'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'File CSV laporan bulanan berhasil diunduh!', 'Ekspor CSV');
  };

  const exportTaxCSV = () => {
    if (!taxReport) return;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const pph23Est = Math.round((taxReport.pph23_base || 0) * 0.02);
    const lines = [
      ['LAPORAN PAJAK BULANAN', esc(companySettings.company_name || 'CV. TELAGA ARTA BARAKA')].join(','),
      ['NPWP', esc(companySettings.npwp || '-')].join(','),
      ['PERIODE MASA PAJAK', esc(taxReport.month || selectedMonth || '2026-08')].join(','),
      '',
      'RINGKASAN KEWAJIBAN PAJAK (SPT MASA)',
      'JENIS PAJAK,KODE BILLING (KAP-KJS),DASAR PENGENAAN (DPP),TARIF,ESTIMASI PAJAK,JATUH TEMPO',
      [
        esc('PPh Final UMKM (PP 55/2022)'),
        '411128-420',
        taxReport.total_income || 0,
        '0.5%',
        Math.round(taxReport.pph_final_05 || 0),
        esc('Tgl 15 bulan berikutnya'),
      ].join(','),
      [
        esc('Objek PPh Pasal 21 (Gaji/Upah/Ongkos)'),
        '411121-100',
        taxReport.pph21_base || 0,
        'TER / Progresif',
        0,
        esc('Lapor tgl 20 bulan berikutnya'),
      ].join(','),
      [
        esc('Objek PPh Pasal 23 (Jasa Perbaikan/Pemasangan)'),
        '411124-104',
        taxReport.pph23_base || 0,
        '2% (NPWP)',
        pph23Est,
        esc('Setor tgl 10 / Lapor tgl 20'),
      ].join(','),
      ...(includePKP
        ? [
            [
              esc('PPN Keluaran (PKP)'),
              '411211-100',
              taxReport.dpp_ppn || 0,
              '11%',
              Math.round(taxReport.ppn_11 || 0),
              esc('Akhir bulan berikutnya'),
            ].join(','),
          ]
        : []),
      '',
      'RINGKASAN KAS & LABA RUGI',
      ['Saldo Awal', taxReport.opening_balance || 0].join(','),
      ['Total Pemasukan / Peredaran Bruto', taxReport.total_income || 0].join(','),
      ['Total Pengeluaran / Biaya', taxReport.total_expense || 0].join(','),
      ['Laba / Rugi Bersih', taxReport.net_profit || 0].join(','),
      ['Saldo Kas Akhir', taxReport.closing_balance || 0].join(','),
      '',
      'REKAP PENGELUARAN PER POS PAJAK',
      'KATEGORI,KETERANGAN,JUMLAH_TX,TOTAL',
      ...(taxReport.expense_breakdown || []).map((b) =>
        [esc(b.category), esc(b.label), b.count, b.total].join(',')
      ),
      '',
      'REKAP OMZET PER PELANGGAN / MATERIAL',
      'SUMBER PENDAPATAN,JUMLAH_TX,TOTAL',
      ...(taxReport.income_breakdown || []).map((inc) =>
        [esc(inc.source), inc.count, inc.total].join(',')
      ),
      '',
      'REKAP MUTASI HARIAN',
      'TANGGAL,PEMASUKAN,PENGELUARAN,SALDO_AKHIR_HARI',
      ...(taxReport.daily_rekap || []).map((d) =>
        [d.date, d.income, d.expense, d.closing].join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spt-laporan-pajak-${taxReport.month || selectedMonth || '2026-08'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'File CSV SPT Laporan Pajak Bulanan siap diserahkan ke petugas pajak!', 'Ekspor CSV Pajak');
  };

  const exportTXT = () => {
    const hdr = ['NO', 'TANGGAL', 'KETERANGAN', 'QTY', 'SATUAN', 'PEMASUKAN', 'PENGELUARAN', 'JUMLAH'];
    const tableRows = transactions.map((t) => [
      String(t.row_no),
      t.tx_date,
      t.description,
      t.qty_text || '-',
      t.unit_price_text || '-',
      t.tx_type === 'INCOME' ? formatRupiah(t.amount) : '-',
      t.tx_type === 'EXPENSE' ? formatRupiah(t.amount) : '-',
      formatRupiah(t.running_balance),
    ]);
    const totalInc = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + t.amount, 0);
    const totalExp = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
    const lastBal = transactions.length ? transactions[transactions.length - 1].running_balance : summary.cash_balance;
    const totalRow = ['', '', 'TOTAL', '', '', formatRupiah(totalInc), formatRupiah(totalExp), formatRupiah(lastBal)];

    const widths = hdr.map((h) => h.length);
    for (const r of [...tableRows, totalRow]) {
      r.forEach((v, i) => {
        if (v.length > widths[i]) widths[i] = v.length;
      });
    }
    const sep = '+-' + widths.map((w) => '-'.repeat(w)).join('-+-') + '-+';
    const fmt = (r) =>
      '| ' +
      r.map((v, i) => (i === 1 || i === 2 ? v.padEnd(widths[i]) : v.padStart(widths[i]))).join(' | ') +
      ' |';

    const lines = [
      companySettings.company_name || 'CV. TELAGA ARTA BARAKA',
      `LAPORAN KEUANGAN & PAJAK PERIODE ${selectedMonth || 'SEMUA'}`,
      '',
      sep,
      '| ' + hdr.map((h, i) => h.padStart(Math.floor((widths[i] + h.length) / 2)).padEnd(widths[i])).join(' | ') + ' |',
      sep,
      ...tableRows.map(fmt),
      sep,
      fmt(totalRow),
      sep,
    ];
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-kas-${selectedMonth || 'semua'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'File TXT perkolom rapi berhasil diunduh!', 'Ekspor TXT');
  };

  const totalIncome = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const closingRunning =
    transactions.length > 0 ? transactions[transactions.length - 1].running_balance : summary.cash_balance;

  const displayedTransactions =
    rowLimit === 'ALL' ? transactions : transactions.slice(0, Number(rowLimit) || 100);

  const revenueAccounts = accounts.filter((a) => a.type === 'REVENUE');
  const expenseAccounts = accounts.filter((a) => a.type === 'EXPENSE');
  const totalRevenueReport = revenueAccounts.reduce((s, a) => s + a.balance, 0);
  const totalExpenseReport = expenseAccounts.reduce((s, a) => s + a.balance, 0);

  return (
    <ProtectedPage menuId="accounting">
      <div className="space-y-5">
        {/* Page Header */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Akuntansi, Buku Kas &amp; Laporan Pajak</h1>
            <p className="text-sm text-muted-foreground">
              Saldo Awal, Pemasukan, Pengeluaran (tanpa Transfer), format kolom QTY/Satuan, impor TXT, &amp; laporan pajak bulanan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setImportModalOpen(true)}>
              <Upload className="h-4 w-4" />
              Impor TXT
            </Button>
            <Button variant="outline" size="sm" onClick={exportTXT}>
              <FileText className="h-4 w-4" />
              Ekspor TXT
            </Button>
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => openCreateModal('OPENING_BALANCE')}>
              <Landmark className="h-4 w-4" />
              + Saldo Awal
            </Button>
            <Button variant="success" size="sm" onClick={() => openCreateModal('INCOME')}>
              <Plus className="h-4 w-4" />
              Pemasukan
            </Button>
            <Button variant="destructive" size="sm" onClick={() => openCreateModal('EXPENSE')}>
              <Plus className="h-4 w-4" />
              Pengeluaran
            </Button>
          </div>
        </div>

        {/* Period Filter Bar */}
        <Card className="no-print">
          <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                Periode Bulan:
              </div>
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
              <Button
                size="sm"
                variant={selectedMonth === '' ? 'default' : 'outline'}
                onClick={() => setSelectedMonth('')}
              >
                Semua Periode
              </Button>
            </div>
            <div className="text-xs font-semibold text-muted-foreground tabular-nums">
              Menampilkan {transactions.length} baris transaksi
            </div>
          </CardContent>
        </Card>

        {/* 4 Summary Cards */}
        <div className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="border-t-4 border-t-sky-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Saldo Awal Periode</CardDescription>
              <CardTitle className="text-xl font-extrabold tabular-nums">
                {formatRupiah(summary.opening_balance)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-t-4 border-t-emerald-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Total Pemasukan</CardDescription>
              <CardTitle className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatRupiah(summary.total_income)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-t-4 border-t-rose-500">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Total Pengeluaran</CardDescription>
              <CardTitle className="text-xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                {formatRupiah(summary.total_expense)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-t-4 border-t-primary">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-bold uppercase">Saldo Akhir (Jumlah)</CardDescription>
              <CardTitle className="text-xl font-extrabold tabular-nums">
                {formatRupiah(summary.cash_balance)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="no-print">
            <TabsTrigger value="transactions">Buku Kas ({transactions.length})</TabsTrigger>
            <TabsTrigger value="tax">Laporan Pajak Bulanan</TabsTrigger>
            <TabsTrigger value="accounts">Akun Perkiraan / COA ({accounts.length})</TabsTrigger>
            <TabsTrigger value="report">Laba Rugi</TabsTrigger>
          </TabsList>

          {/* TAB 1: SPREADSHEET LEDGER */}
          <TabsContent value="transactions" className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2 flex-1 min-w-[240px]">
                    <Input
                      className="max-w-xs"
                      placeholder="Cari keterangan, qty, satuan..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select
                      className="flex h-10 rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                    >
                      <option value="">Semua Tipe</option>
                      <option value="OPENING_BALANCE">Saldo Awal</option>
                      <option value="INCOME">Pemasukan</option>
                      <option value="EXPENSE">Pengeluaran</option>
                    </select>
                    <select
                      className="flex h-10 rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      value={filterTaxCat}
                      onChange={(e) => setFilterTaxCat(e.target.value)}
                    >
                      <option value="">Semua Pos Pajak</option>
                      <option value="UMKM_FINAL">Omzet (PPh Final 0,5%)</option>
                      <option value="PPH21">Gaji/Upah/Ongkos (PPh 21)</option>
                      <option value="PPH23">Jasa/Perbaikan (PPh 23)</option>
                      <option value="OPERASIONAL_MATERIAL">BBM &amp; Sparepart</option>
                      <option value="OPERASIONAL">Operasional Umum</option>
                      <option value="NON_OBJEK">Saldo Awal</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Tampil:</span>
                    <select
                      className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
                      value={rowLimit}
                      onChange={(e) => setRowLimit(e.target.value)}
                    >
                      <option value="100">100 baris</option>
                      <option value="250">250 baris</option>
                      <option value="ALL">Semua ({transactions.length})</option>
                    </select>
                  </div>
                </div>

                <div className="max-h-[70vh] overflow-auto rounded-xl border">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
                      <TableRow>
                        <TableHead className="w-12 text-center">NO</TableHead>
                        <TableHead className="whitespace-nowrap">TANGGAL</TableHead>
                        <TableHead>KETERANGAN</TableHead>
                        <TableHead className="text-right">QTY</TableHead>
                        <TableHead className="text-right">SATUAN</TableHead>
                        <TableHead className="text-right text-emerald-700 dark:text-emerald-400">PEMASUKAN</TableHead>
                        <TableHead className="text-right text-rose-700 dark:text-rose-400">PENGELUARAN</TableHead>
                        <TableHead className="text-right">JUMLAH</TableHead>
                        <TableHead className="no-print text-center">AKSI</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {displayedTransactions.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="h-28 text-center text-muted-foreground">
                            Tidak ada transaksi pada periode atau filter ini.
                          </TableCell>
                        </TableRow>
                      ) : (
                        displayedTransactions.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                              {t.row_no}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs font-medium tabular-nums">
                              {t.tx_date}
                            </TableCell>
                            <TableCell>
                              <div className="font-semibold text-sm">{t.description}</div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                {t.tx_type === 'OPENING_BALANCE' && <Badge variant="info">SALDO AWAL</Badge>}
                                {t.tax_category && <span>[{t.tax_category}]</span>}
                                {t.receipt_image && (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptPreview(t)}
                                    className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                                  >
                                    <Receipt className="h-3 w-3" /> Struk
                                  </button>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right text-xs tabular-nums">{t.qty_text || '-'}</TableCell>
                            <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                              {t.unit_price_text || '-'}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                              {t.tx_type === 'INCOME' ? formatRupiah(t.amount) : '-'}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                              {t.tx_type === 'EXPENSE' ? formatRupiah(t.amount) : '-'}
                            </TableCell>
                            <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                              {formatRupiah(t.running_balance)}
                            </TableCell>
                            <TableCell className="no-print text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditModal(t)}
                                  title="Edit tanggal / data transaksi"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="text-destructive hover:bg-destructive/10"
                                  onClick={() => deleteTransaction(t.id)}
                                  title="Hapus"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}

                      {transactions.length > 0 && (
                        <TableRow className="bg-muted/70 font-extrabold">
                          <TableCell colSpan={5} className="text-right text-xs uppercase tracking-wider">
                            TOTAL ({transactions.length} BARIS)
                          </TableCell>
                          <TableCell className="text-right text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {formatRupiah(totalIncome)}
                          </TableCell>
                          <TableCell className="text-right text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
                            {formatRupiah(totalExpense)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">
                            {formatRupiah(closingRunning)}
                          </TableCell>
                          <TableCell className="no-print" />
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: MONTHLY TAX REPORT FOR PETUGAS PAJAK */}
          <TabsContent value="tax" className="space-y-4">
            <Card className="print-only-area">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b">
                <div>
                  <CardTitle className="text-lg">
                    LAPORAN PAJAK &amp; REKAP KEUANGAN BULANAN — {companySettings.company_name}
                  </CardTitle>
                  <CardDescription>
                    Periode Pajak: <strong>{taxReport?.month || selectedMonth || '2026-08'}</strong> &bull; NPWP:{' '}
                    <strong>{companySettings.npwp || 'Belum diisi di Pengaturan'}</strong> &bull;{' '}
                    {companySettings.address}
                  </CardDescription>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePKP}
                      onChange={(e) => setIncludePKP(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    Tampilkan Referensi PPN 11% (PKP)
                  </label>
                  <Button size="sm" variant="outline" onClick={exportTaxCSV}>
                    <Download className="h-4 w-4" />
                    CSV Pajak
                  </Button>
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Cetak PDF Lapor Pajak
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-5 space-y-6">
                {taxReport && (
                  <>
                    {/* Tax Calculation Summary Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border p-3.5 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-muted-foreground">
                          Peredaran Bruto / Omzet
                        </div>
                        <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatRupiah(taxReport.total_income)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {taxReport.income_count} transaksi pemasukan
                        </div>
                      </div>

                      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
                          PPh Final UMKM (0,5% PP 55/2022)
                        </div>
                        <div className="text-lg font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                          {formatRupiah(taxReport.pph_final_05)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          0,5% &times; {formatRupiah(taxReport.total_income)}
                        </div>
                      </div>

                      <div className="rounded-xl border p-3.5 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-muted-foreground">
                          Total Biaya / Pengeluaran
                        </div>
                        <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatRupiah(taxReport.total_expense)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {taxReport.expense_count} transaksi pengeluaran
                        </div>
                      </div>

                      <div className="rounded-xl border border-primary/40 bg-primary/5 p-3.5 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-muted-foreground">
                          Laba Bersih / Saldo Akhir
                        </div>
                        <div className="text-lg font-extrabold tabular-nums">
                          {formatRupiah(taxReport.net_profit)}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          Saldo Kas Akhir: {formatRupiah(taxReport.closing_balance)}
                        </div>
                      </div>
                    </div>

                    {includePKP && (
                      <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                        <div>
                          <div className="text-xs font-bold uppercase text-sky-700 dark:text-sky-300">Dasar Pengenaan Pajak (DPP)</div>
                          <div className="text-base font-extrabold tabular-nums">{formatRupiah(taxReport.dpp_ppn)}</div>
                        </div>
                        <div>
                          <div className="text-xs font-bold uppercase text-sky-700 dark:text-sky-300">Estimasi PPN Keluaran (11%)</div>
                          <div className="text-base font-extrabold tabular-nums">{formatRupiah(taxReport.ppn_11)}</div>
                        </div>
                        <div>
                          <div className="text-xs font-bold uppercase text-sky-700 dark:text-sky-300">Total Omzet + PPN 11%</div>
                          <div className="text-base font-extrabold tabular-nums">
                            {formatRupiah(taxReport.dpp_ppn + taxReport.ppn_11)}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Kewajiban Pajak Bulanan (SPT Masa & Kode Billing) */}
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold uppercase tracking-wide">
                        Ringkasan Kewajiban &amp; Kode Billing Pajak Bulanan (SPT Masa)
                      </h3>
                      <div className="rounded-xl border overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Jenis Pajak</TableHead>
                              <TableHead className="whitespace-nowrap">Kode Billing (KAP-KJS)</TableHead>
                              <TableHead className="text-right">Dasar Pengenaan (DPP)</TableHead>
                              <TableHead className="text-right">Tarif</TableHead>
                              <TableHead className="text-right">Estimasi Pajak</TableHead>
                              <TableHead className="whitespace-nowrap">Batas Setor / Lapor</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            <TableRow>
                              <TableCell className="text-xs font-semibold">PPh Final UMKM (PP 55/2022)</TableCell>
                              <TableCell className="font-mono text-xs">411128-420</TableCell>
                              <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                                {formatRupiah(taxReport.total_income)}
                              </TableCell>
                              <TableCell className="text-right text-xs">0,5%</TableCell>
                              <TableCell className="text-right text-xs font-extrabold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap">
                                {formatRupiah(Math.round(taxReport.pph_final_05 || 0))}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                Tgl 15 bulan berikutnya
                              </TableCell>
                            </TableRow>
                            <TableRow>
                              <TableCell className="text-xs font-semibold">
                                Objek PPh Pasal 21 (Gaji, Upah &amp; Ongkos Angkut)
                              </TableCell>
                              <TableCell className="font-mono text-xs">411121-100</TableCell>
                              <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                                {formatRupiah(taxReport.pph21_base)}
                              </TableCell>
                              <TableCell className="text-right text-xs">TER / PTKP</TableCell>
                              <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                                Sesuai PTKP/TER
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                Lapor tgl 20 bulan berikutnya
                              </TableCell>
                            </TableRow>
                            <TableRow>
                              <TableCell className="text-xs font-semibold">
                                Objek PPh Pasal 23 (Jasa Perbaikan &amp; Pemasangan)
                              </TableCell>
                              <TableCell className="font-mono text-xs">411124-104</TableCell>
                              <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                                {formatRupiah(taxReport.pph23_base)}
                              </TableCell>
                              <TableCell className="text-right text-xs">2% (NPWP)</TableCell>
                              <TableCell className="text-right text-xs font-bold tabular-nums whitespace-nowrap">
                                {formatRupiah(Math.round((taxReport.pph23_base || 0) * 0.02))}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                Setor tgl 10 / Lapor tgl 20
                              </TableCell>
                            </TableRow>
                            {includePKP && (
                              <TableRow>
                                <TableCell className="text-xs font-semibold">PPN Keluaran (PKP)</TableCell>
                                <TableCell className="font-mono text-xs">411211-100</TableCell>
                                <TableCell className="text-right text-xs tabular-nums whitespace-nowrap">
                                  {formatRupiah(taxReport.dpp_ppn)}
                                </TableCell>
                                <TableCell className="text-right text-xs">11%</TableCell>
                                <TableCell className="text-right text-xs font-extrabold text-sky-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
                                  {formatRupiah(Math.round(taxReport.ppn_11 || 0))}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                  Akhir bulan berikutnya
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </div>

                    {/* Expense & Income Breakdown */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      <div className="space-y-2">
                        <h3 className="text-sm font-bold uppercase tracking-wide">
                          Rekap Pengeluaran per Pos Pajak
                        </h3>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Pos / Kategori Pajak</TableHead>
                              <TableHead className="text-right">Tx</TableHead>
                              <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {(taxReport.expense_breakdown || []).map((b) => (
                              <TableRow key={b.category}>
                                <TableCell className="text-xs font-semibold">{b.label}</TableCell>
                                <TableCell className="text-right text-xs tabular-nums">{b.count}</TableCell>
                                <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                                  {formatRupiah(b.total)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-sm font-bold uppercase tracking-wide">
                          Rekap Omzet per Pelanggan / Material
                        </h3>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Sumber Pendapatan</TableHead>
                              <TableHead className="text-right">Tx</TableHead>
                              <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {(taxReport.income_breakdown || []).map((inc) => (
                              <TableRow key={inc.source}>
                                <TableCell className="text-xs font-semibold">{inc.source}</TableCell>
                                <TableCell className="text-right text-xs tabular-nums">{inc.count}</TableCell>
                                <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                  {formatRupiah(inc.total)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>

                    {/* Daily Rekap Table */}
                    <div className="space-y-2">
                      <h3 className="text-sm font-bold uppercase tracking-wide">
                        Rekapitulasi Mutasi Kas Harian (Tanggal 1–31)
                      </h3>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Tanggal</TableHead>
                            <TableHead className="text-right">Pemasukan</TableHead>
                            <TableHead className="text-right">Pengeluaran</TableHead>
                            <TableHead className="text-right">Saldo Akhir Hari</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(taxReport.daily_rekap || []).map((d) => (
                            <TableRow key={d.date}>
                              <TableCell className="text-xs font-semibold tabular-nums">{formatDateID(d.date)}</TableCell>
                              <TableCell className="text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {d.income > 0 ? formatRupiah(d.income) : '-'}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                                {d.expense > 0 ? formatRupiah(d.expense) : '-'}
                              </TableCell>
                              <TableCell className="text-right text-xs font-bold tabular-nums">
                                {formatRupiah(d.closing)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Signature block for tax print */}
                    <div className="flex justify-end pt-6">
                      <div className="text-center text-xs">
                        <div>{companySettings.city || 'Jakarta'}, {formatDateID(todayISO())}</div>
                        <div className="text-muted-foreground">Penanggung Jawab Laporan Pajak</div>
                        <div className="mt-14 font-bold underline">{companySettings.leader_name || 'Administrator'}</div>
                        <div className="text-muted-foreground">{companySettings.leader_title || 'Direktur'}</div>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: COA */}
          <TabsContent value="accounts" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Daftar Akun Perkiraan (Chart of Accounts)</CardTitle>
                  <CardDescription>Saldo per akun untuk periode {selectedMonth || 'Keseluruhan'}</CardDescription>
                </div>
                <Button size="sm" onClick={() => setAccModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Tambah Akun
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama Akun</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Keterangan</TableHead>
                      <TableHead className="text-right">Saldo</TableHead>
                      <TableHead className="text-center">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.map((acc) => (
                      <TableRow key={acc.id}>
                        <TableCell className="font-mono font-bold">{acc.code}</TableCell>
                        <TableCell className="font-semibold">{acc.name}</TableCell>
                        <TableCell><Badge variant="outline">{acc.type}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{acc.description || '-'}</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">{formatRupiah(acc.balance)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => deleteAccount(acc.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: LABA RUGI */}
          <TabsContent value="report">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-emerald-600 dark:text-emerald-400">Pendapatan (Revenue)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {revenueAccounts.map((a) => (
                    <div key={a.id} className="flex items-center justify-between border-b py-2 text-sm">
                      <span>{a.code} — {a.name}</span>
                      <span className="font-bold tabular-nums">{formatRupiah(a.balance)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    <span>Total Pendapatan</span>
                    <span>{formatRupiah(totalRevenueReport)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-rose-600 dark:text-rose-400">Beban &amp; Pengeluaran (Expense)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {expenseAccounts.map((a) => (
                    <div key={a.id} className="flex items-center justify-between border-b py-2 text-sm">
                      <span>{a.code} — {a.name}</span>
                      <span className="font-bold tabular-nums">{formatRupiah(a.balance)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                    <span>Total Beban</span>
                    <span>{formatRupiah(totalExpenseReport)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2 border-primary/40 bg-primary/5">
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Laba / Rugi Bersih Periode {selectedMonth || 'Keseluruhan'}
                    </div>
                    <div className="text-xs text-muted-foreground">Total Pendapatan dikurangi Total Beban</div>
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums">
                    {formatRupiah(totalRevenueReport - totalExpenseReport)}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Create / Edit Modal */}
      <TransactionFormModal
        open={txModalOpen}
        onOpenChange={(v) => {
          setTxModalOpen(v);
          if (!v) setEditingTx(null);
        }}
        defaultType={txModalType}
        defaultMonth={selectedMonth || '2026-08'}
        editTx={editingTx}
        onSaved={loadAll}
      />

      {/* Import TXT / TSV Modal */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Impor Data Buku Kas dari File TXT / Excel</DialogTitle>
            <DialogDescription>
              Pilih file .txt atau tempel langsung isi tabel berkolom (NO | TANGGAL | KETERANGAN | QTY | SATUAN | PEMASUKAN | PENGELUARAN | JUMLAH).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitImport} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Bulan Target Impor</Label>
                <Input type="month" value={importMonth} onChange={(e) => setImportMonth(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Upload File (.txt / .tsv)</Label>
                <Input type="file" accept=".txt,.tsv,.csv" onChange={handleImportFile} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Atau Tempel Teks Tabel di Sini</Label>
              <textarea
                rows={7}
                className="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs"
                placeholder="| 1 | 01-Aug-24 | SALDO | - | - | - | - | Rp100.000.000 |"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
            </div>
            <div className="rounded-xl border bg-muted/40 px-3 py-2 text-xs font-semibold">
              Terdeteksi: <span className="text-primary">{parsedImportPreview.length} baris transaksi valid</span> siap diimpor ke bulan {importMonth}.
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setImportModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={importing || parsedImportPreview.length === 0}>
                <FileSpreadsheet className="h-4 w-4" />
                {importing ? 'Mengimpor...' : `Impor ${parsedImportPreview.length} Baris`}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add COA Account Modal */}
      <Dialog open={accModalOpen} onOpenChange={setAccModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Akun Perkiraan (COA)</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveAccount} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kode Akun</Label>
                <Input
                  placeholder="5104"
                  value={accForm.code}
                  onChange={(e) => setAccForm({ ...accForm, code: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tipe Akun</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={accForm.type}
                  onChange={(e) => setAccForm({ ...accForm, type: e.target.value })}
                >
                  <option value="ASSET">ASSET</option>
                  <option value="LIABILITY">LIABILITY</option>
                  <option value="EQUITY">EQUITY</option>
                  <option value="REVENUE">REVENUE</option>
                  <option value="EXPENSE">EXPENSE</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Nama Akun</Label>
              <Input
                placeholder="Beban BBM & Solar Crusher"
                value={accForm.name}
                onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Keterangan</Label>
              <Input
                placeholder="Opsional"
                value={accForm.description}
                onChange={(e) => setAccForm({ ...accForm, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAccModalOpen(false)}>Batal</Button>
              <Button type="submit">Simpan Akun</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Receipt Preview */}
      <Dialog open={Boolean(receiptPreview)} onOpenChange={() => setReceiptPreview(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Bukti Struk — {receiptPreview?.tx_number}</DialogTitle>
          </DialogHeader>
          {receiptPreview?.receipt_image && (
            <img
              src={receiptPreview.receipt_image}
              alt="Bukti Struk"
              className="max-h-[70vh] w-full rounded-xl border object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}
