'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Calculator,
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
import { printTaxReportPDF } from '@/lib/taxPdfPrint';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { AppLoader } from '@/components/AppLoader';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { FinancialReportsSection } from '@/components/FinancialReportsSection';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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

const VIEW_META = {
  transactions: {
    title: 'Akuntansi (Buku Kas)',
    subtitle: 'Pencatatan Saldo Awal, Pemasukan, Pengeluaran, impor/ekspor TXT & CSV.',
  },
  laba_rugi: {
    title: 'Laporan Laba Rugi',
    subtitle: 'Ringkasan pendapatan usaha, beban operasional, penyusutan, dan laba bersih periode berjalan.',
  },
  neraca: {
    title: 'Neraca (Posisi Keuangan)',
    subtitle: 'Laporan posisi Aktiva (Kas, Piutang, Persediaan, Aktiva Tetap) dan Pasiva (Kewajiban & Ekuitas).',
  },
  aktiva_tetap: {
    title: 'Daftar Aktiva Tetap & Penyusutan',
    subtitle: 'Rekap aset tetap perusahaan, kelompok harta fiskal, penyusutan garis lurus, dan nilai buku bersih.',
  },
  pajak: {
    title: 'Laporan Pajak Bulanan',
    subtitle: 'Ringkasan kewajiban SPT Masa, PPh Final UMKM 0,5%, PPh 21, PPh 23, kode billing & cetak PDF resmi.',
  },
  accounts: {
    title: 'Akun Perkiraan (COA)',
    subtitle: 'Daftar akun perkiraan akuntansi (Asset, Liability, Equity, Revenue, Expense) dan saldo periode aktif.',
  },
};

function AccountingPageContent() {
  const { txRefreshCounter, companySettings } = useApp();
  const searchParams = useSearchParams();
  const rawView = searchParams.get('view') || 'transactions';
  const activeView = VIEW_META[rawView] ? rawView : 'transactions';
  const isFinancialReportView =
    activeView === 'laba_rugi' ||
    activeView === 'neraca' ||
    activeView === 'aktiva_tetap' ||
    activeView === 'pajak';
  const [filterMode, setFilterMode] = useState('month'); // 'month' | 'range' | 'all'
  const [selectedMonth, setSelectedMonth] = useState('2026-08');
  const [startDate, setStartDate] = useState('2026-08-01');
  const [endDate, setEndDate] = useState('2026-08-31');
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [assets, setAssets] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [summary, setSummary] = useState({
    opening_balance: 0,
    total_income: 0,
    total_expense: 0,
    net_profit: 0,
    cash_balance: 0,
    receivables: 0,
    payables: 0,
  });
  const [taxReport, setTaxReport] = useState(null);
  const [includePKP, setIncludePKP] = useState(false);
  const [includeLedgerInPDF, setIncludeLedgerInPDF] = useState(true);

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
  const [taxGuideOpen, setTaxGuideOpen] = useState(false);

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

  const loadAll = useCallback(async () => {
    try {
      const periodParams = new URLSearchParams();
      if (filterMode === 'range') {
        if (startDate) periodParams.set('start_date', startDate);
        if (endDate) periodParams.set('end_date', endDate);
      } else if (filterMode === 'month' && selectedMonth) {
        periodParams.set('month', selectedMonth);
      }
      const periodQS = periodParams.toString();

      const txParams = new URLSearchParams(periodParams);
      if (filterType) txParams.set('tx_type', filterType);
      if (filterTaxCat) txParams.set('tax_category', filterTaxCat);
      if (search) txParams.set('q', search);

      const taxParams = new URLSearchParams(periodParams);
      if (filterMode === 'all') {
        taxParams.set('all', '1');
      } else if (!periodQS) {
        taxParams.set('month', '2026-08');
      }

      const [sumData, accData, txData, taxData, assetData, stockData] = await Promise.all([
        apiFetch(`/api/accounting/summary${periodQS ? '?' + periodQS : ''}`),
        apiFetch(`/api/accounts${periodQS ? '?' + periodQS : ''}`),
        apiFetch(`/api/transactions?${txParams.toString()}`),
        apiFetch(`/api/accounting/tax-report?${taxParams.toString()}`),
        apiFetch('/api/assets', { notifyError: false }),
        apiFetch('/api/stock/items', { notifyError: false }),
      ]);
      if (sumData) setSummary(sumData);
      setAccounts(accData || []);
      setTransactions(txData || []);
      setTaxReport(taxData || null);
      setAssets(assetData || []);
      setStockItems(stockData || []);
    } catch {
      // handled
    }
  }, [filterMode, selectedMonth, startDate, endDate, filterType, filterTaxCat, search]);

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
      if (importMonth) {
        setFilterMode('month');
        setSelectedMonth(importMonth);
      }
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
    a.download = `laporan-pajak-akuntansi-${activePeriodSlug}.csv`;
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
    a.download = `spt-laporan-pajak-${activePeriodSlug}.csv`;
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
      `LAPORAN KEUANGAN & PAJAK PERIODE ${activePeriodLabel}`,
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
    a.download = `laporan-kas-${activePeriodSlug}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'File TXT perkolom rapi berhasil diunduh!', 'Ekspor TXT');
  };

  const exportTaxFormulaTXT = () => {
    const period = taxReport?.month || activePeriodLabel;
    const omzet = taxReport?.total_income || 0;
    const biaya = taxReport?.total_expense || 0;
    const laba = taxReport?.net_profit || 0;
    const pphFinal = Math.round(taxReport?.pph_final_05 || 0);
    const pph21Base = taxReport?.pph21_base || 0;
    const pph23Base = taxReport?.pph23_base || 0;
    const pph23Est2 = Math.round(pph23Base * 0.02);
    const pph23Est4 = Math.round(pph23Base * 0.04);
    const ppn11 = Math.round(taxReport?.ppn_11 || 0);
    const pphBadan11 = Math.max(0, Math.round(laba * 0.11));

    const lines = [
      `PANDUAN & RUMUS PERHITUNGAN PAJAK BULANAN`,
      `Perusahaan : ${companySettings.company_name || 'CV. TELAGA ARTA BARAKA'}`,
      `NPWP       : ${companySettings.npwp || '-'}`,
      `Periode    : ${period}`,
      `====================================================================`,
      ``,
      `1. PAJAK OMZET — PPh FINAL UMKM 0,5% (PP 55/2022)`,
      `   Tarif        : 0,5% dari Peredaran Bruto / Total Pemasukan (omzet <= Rp4,8 M/tahun)`,
      `   Rumus        : PPh Final = 0,5% x Total Pemasukan`,
      `   Kode Billing : 411128-420 | Batas Setor: Tanggal 15 bulan berikutnya`,
      `   Simulasi     : 0,5% x ${formatRupiah(omzet)} = ${formatRupiah(pphFinal)}`,
      `   Catatan      : Saldo Awal (OPENING_BALANCE) BUKAN objek pajak omzet.`,
      ``,
      `2. PAJAK JASA — PPh PASAL 23 (Jasa Perbaikan, Pemasangan, Teknik, Sewa Alat)`,
      `   Tarif        : 2% (jika penyedia jasa punya NPWP) | 4% (jika tanpa NPWP)`,
      `   Rumus        : PPh 23 = 2% x Nilai Bruto Jasa (atau 4% tanpa NPWP)`,
      `   Kode Billing : 411124-104 | Setor: Tgl 10 | Lapor SPT Unifikasi: Tgl 20`,
      `   Simulasi     : Dasar Jasa = ${formatRupiah(pph23Base)} -> 2% = ${formatRupiah(pph23Est2)} (4% = ${formatRupiah(pph23Est4)})`,
      ``,
      `3. PAJAK GAJI, UPAH & ONGKOS SOPIR — PPh PASAL 21 (PP 58/2023 - TER)`,
      `   Tarif Tetap  : Tarif Efektif Rata-rata (TER) 0% - 34% sesuai kategori PTKP (A/B/C)`,
      `   Tarif Harian : <= Rp450.000/hari = 0% | > Rp450.000 s/d Rp2.500.000/hari = 0,5% x Bruto`,
      `   Kode Billing : 411121-100 | Setor: Tgl 10 | Lapor SPT Masa: Tgl 20`,
      `   Simulasi     : Total Objek PPh 21 Periode Ini = ${formatRupiah(pph21Base)}`,
      ``,
      `4. PAJAK PERTAMBAHAN NILAI — PPN 11% (KHUSUS JIKA SUDAH PKP)`,
      `   Tarif        : 11% dari Dasar Pengenaan Pajak (DPP / Harga Jual)`,
      `   Rumus        : PPN Keluaran = 11% x Omzet | PPN Kurang Bayar = PPN Keluaran - PPN Masukan`,
      `   Kode Billing : 411211-100 | Setor & Lapor: Akhir bulan berikutnya`,
      `   Simulasi     : 11% x ${formatRupiah(omzet)} = ${formatRupiah(ppn11)}`,
      `   Catatan      : Jika belum PKP, tidak wajib memungut/menyetor PPN.`,
      ``,
      `5. PPh BADAN TARIF UMUM (ALTERNATIF JIKA NON-FINAL / OMZET > Rp4,8 M)`,
      `   Tarif        : 11% (Fasilitas Pasal 31E: 50% x 22%) atau 22% normal atas Laba Bersih Fiskal`,
      `   Rumus        : Laba Bersih = Pemasukan - Pengeluaran | PPh Badan = 11% x Laba Bersih Fiskal`,
      `   Simulasi     : Laba ${formatRupiah(laba)} -> Estimasi 11% = ${formatRupiah(pphBadan11)}`,
      ``,
      `6. RUMUS BUKU KAS & POS BIAYA`,
      `   Saldo Akhir  : Saldo Awal + Total Pemasukan - Total Pengeluaran`,
      `   Total Baris  : QTY x Harga Satuan`,
      `   Biaya BBM/Material/Operasional (${formatRupiah(biaya - pph21Base - pph23Base)}) menjadi pengurang laba fiskal.`,
    ];

    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panduan-rumus-pajak-${activePeriodSlug}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'Catatan panduan & rumus pajak berhasil diunduh (.TXT)!', 'Rumus Pajak');
  };

  const totalIncome = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const closingRunning =
    transactions.length > 0 ? transactions[transactions.length - 1].running_balance : summary.cash_balance;

  const displayedTransactions =
    rowLimit === 'ALL' ? transactions : transactions.slice(0, Number(rowLimit) || 100);

  const reportCutoffDate = (() => {
    if (filterMode === 'range' && endDate) return endDate;
    if (filterMode === 'month' && selectedMonth) {
      const [y, m] = selectedMonth.split('-').map(Number);
      if (y && m) {
        const lastDay = String(new Date(y, m, 0).getDate()).padStart(2, '0');
        return `${y}-${String(m).padStart(2, '0')}-${lastDay}`;
      }
    }
    return todayISO();
  })();

  const meta = VIEW_META[activeView] || VIEW_META.transactions;

  return (
    <ProtectedPage menuId="accounting">
      <div className="space-y-5">
        {/* Page Header — Dinamis Sesuai Submenu Laporan */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-primary">Menu Laporan</div>
            <h1 className="text-2xl font-extrabold tracking-tight">{meta.title}</h1>
            <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(activeView === 'transactions' || activeView === 'pajak') && (
              <Button
                variant="outline"
                size="sm"
                className="border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                onClick={() => setTaxGuideOpen(true)}
              >
                <Calculator className="h-4 w-4" />
                Rumus &amp; Panduan Pajak
              </Button>
            )}
            {activeView === 'transactions' && (
              <>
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
              </>
            )}
            {activeView === 'accounts' && (
              <Button size="sm" onClick={() => setAccModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Tambah Akun COA
              </Button>
            )}
          </div>
        </div>

        {/* Period Filter Bar (Bulan / Rentang Tanggal / Semua) */}
        <Card className="no-print">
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
                Periode aktif: <strong className="text-foreground">{activePeriodLabel}</strong> &bull;{' '}
                {transactions.length} baris transaksi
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
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedMonth(todayISO().slice(0, 7))}
                >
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
                <div className="flex flex-wrap items-center gap-1.5 ml-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStartDate('2026-08-01');
                      setEndDate('2026-08-07');
                    }}
                  >
                    1–7 Agu
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStartDate('2026-08-08');
                      setEndDate('2026-08-15');
                    }}
                  >
                    8–15 Agu
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStartDate('2026-08-16');
                      setEndDate('2026-08-23');
                    }}
                  >
                    16–23 Agu
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStartDate('2026-08-24');
                      setEndDate('2026-08-31');
                    }}
                  >
                    24–31 Agu
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setStartDate('2026-08-01');
                      setEndDate('2026-08-31');
                    }}
                  >
                    Full Agu 2026
                  </Button>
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
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4 Summary Cards — Tampil di Submenu Akuntansi (Buku Kas) */}
        {activeView === 'transactions' && (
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
        )}

        {/* SUBMENU 1: AKUNTANSI (BUKU KAS) */}
        {activeView === 'transactions' && (
          <div className="space-y-4">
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
          </div>
        )}

        {/* SUBMENU 2-5: LABA RUGI, NERACA, DAFTAR AKTIVA TETAP, LAPORAN PAJAK */}
        {isFinancialReportView && (
          <div className="space-y-4">
            <FinancialReportsSection
              subTab={activeView}
              companySettings={companySettings}
              periodLabel={activePeriodLabel}
              cutoffDate={reportCutoffDate}
              summary={summary}
              accounts={accounts}
              assets={assets}
              stockItems={stockItems}
              taxReport={taxReport}
              taxReportPanel={
            <Card className="print-only-area">
              <CardHeader className="space-y-4 border-b">
                {/* Action Toolbar */}
                <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePKP}
                        onChange={(e) => setIncludePKP(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      Referensi PPN 11% (PKP)
                    </label>
                    <label className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeLedgerInPDF}
                        onChange={(e) => setIncludeLedgerInPDF(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      Lampiran Rincian Transaksi ({transactions.length} baris) di PDF
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                      onClick={() => setTaxGuideOpen(true)}
                    >
                      <BookOpen className="h-4 w-4" />
                      Rumus Pajak
                    </Button>
                    <Button size="sm" variant="outline" onClick={exportTaxCSV}>
                      <Download className="h-4 w-4" />
                      CSV Pajak
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        printTaxReportPDF({
                          companySettings,
                          taxReport,
                          transactions,
                          periodLabel: taxReport?.month || activePeriodLabel,
                          includePKP,
                          includeLedger: includeLedgerInPDF,
                        })
                      }
                    >
                      <Printer className="h-4 w-4" />
                      Cetak PDF Lapor Pajak
                    </Button>
                  </div>
                </div>

                {/* Kop Surat Perusahaan */}
                <div className="flex flex-wrap items-center gap-4 border-b-[3px] border-double border-foreground/80 pb-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-700 to-slate-900 text-lg font-black tracking-wider text-white shadow-sm">
                    {(companySettings.company_name || 'CV')
                      .replace(/[^a-zA-Z0-9\s]/g, ' ')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase() || 'SQ'}
                  </div>
                  <div className="space-y-0.5 flex-1 min-w-[240px]">
                    <div className="text-xl font-black uppercase tracking-wide">
                      {companySettings.company_name || 'CV. TELAGA ARTA BARAKA'}
                    </div>
                    {companySettings.tagline && (
                      <div className="text-xs font-semibold text-primary">{companySettings.tagline}</div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      {companySettings.address || '-'} &bull; Telp: {companySettings.phone || '-'} &bull; Email:{' '}
                      {companySettings.email || '-'}
                      {companySettings.website ? ` • Web: ${companySettings.website}` : ''}
                    </div>
                    <div className="text-xs font-bold">
                      NPWP: {companySettings.npwp || 'Belum diisi di Pengaturan'}
                      {companySettings.bank_account
                        ? ` • Rekening: ${companySettings.bank_name} ${companySettings.bank_account} (${companySettings.bank_holder})`
                        : ''}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Laporan Pajak &amp; Keuangan
                    </div>
                    <div className="text-base font-extrabold text-primary">
                      Periode: {taxReport?.month || activePeriodLabel}
                    </div>
                  </div>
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
              }
            />
          </div>
        )}

        {/* SUBMENU 6: AKUN PERKIRAAN (COA) */}
        {activeView === 'accounts' && (
          <div className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Daftar Akun Perkiraan (Chart of Accounts)</CardTitle>
                  <CardDescription>Saldo per akun untuk periode {activePeriodLabel}</CardDescription>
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
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <TransactionFormModal
        open={txModalOpen}
        onOpenChange={(v) => {
          setTxModalOpen(v);
          if (!v) setEditingTx(null);
        }}
        defaultType={txModalType}
        defaultMonth={
          filterMode === 'range' && startDate
            ? startDate.slice(0, 7)
            : selectedMonth || '2026-08'
        }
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

      {/* Panduan & Rumus Pajak Modal */}
      <Dialog open={taxGuideOpen} onOpenChange={setTaxGuideOpen}>
        <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Calculator className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              Panduan &amp; Rumus Perhitungan Pajak Bulanan (CV / Usaha)
            </DialogTitle>
            <DialogDescription>
              Catatan lengkap tarif, rumus, kode billing (KAP-KJS), jadwal lapor, serta simulasi otomatis dari data
              periode <strong>{taxReport?.month || selectedMonth || '2026-08'}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {/* 1. Pajak Omzet */}
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-amber-800 dark:text-amber-300">
                  1. Pajak Omzet — PPh Final UMKM (0,5% — PP 55/2022)
                </h4>
                <Badge variant="outline" className="font-mono text-[11px]">
                  Kode Billing: 411128-420
                </Badge>
              </div>
              <div className="rounded-lg bg-background/80 border px-3 py-2 font-mono text-xs font-bold">
                Rumus: PPh Final = 0,5% &times; Total Pemasukan (Peredaran Bruto Bulanan)
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
                <li>
                  Berlaku untuk CV dengan omzet bruto &le; Rp4,8 Miliar/tahun (masa manfaat 4 tahun pajak untuk CV sesuai
                  PP 55/2022).
                </li>
                <li>
                  <strong>Saldo Awal</strong> (<code>OPENING_BALANCE</code>) <strong>tidak</strong> dihitung sebagai omzet
                  pajak.
                </li>
                <li>
                  <strong>Batas Setor:</strong> Maksimal tanggal <strong>15 bulan berikutnya</strong> (sekaligus dianggap
                  sudah lapor saat NTPN tervalidasi).
                </li>
              </ul>
              {taxReport && (
                <div className="rounded-lg bg-amber-500/15 px-3 py-2 text-xs font-semibold tabular-nums">
                  Simulasi Periode {taxReport.month}: 0,5% &times; {formatRupiah(taxReport.total_income)} ={' '}
                  <span className="font-extrabold text-amber-800 dark:text-amber-300">
                    {formatRupiah(Math.round(taxReport.pph_final_05 || 0))}
                  </span>
                </div>
              )}
            </div>

            {/* 2. Pajak Jasa */}
            <div className="rounded-xl border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold">2. Pajak Jasa — PPh Pasal 23 (Tarif 2% / 4%)</h4>
                <Badge variant="outline" className="font-mono text-[11px]">
                  Kode Billing: 411124-104
                </Badge>
              </div>
              <div className="rounded-lg bg-muted/60 border px-3 py-2 font-mono text-xs font-bold space-y-0.5">
                <div>&bull; Penyedia jasa punya NPWP : PPh 23 = 2% &times; Nilai Bruto Jasa</div>
                <div>&bull; Penyedia jasa TANPA NPWP : PPh 23 = 4% &times; Nilai Bruto Jasa</div>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
                <li>
                  Berlaku untuk jasa teknik, jasa perbaikan/servis mesin, pemasangan instalasi, sewa alat/truk, dsb.
                  (contoh di buku kas: <em>pemasangan contactor, ongkos dinamo, mekanik loader</em>).
                </li>
                <li>
                  <strong>Catatan penting:</strong> Pemotongan 2% dikenakan atas <strong>nilai jasanya saja</strong> jika
                  material dan jasa dipisah di faktur/nota; jika digabung, dikenakan dari total bruto.
                </li>
                <li>
                  <strong>Batas Setor:</strong> Tgl <strong>10</strong> bulan berikutnya &bull;{' '}
                  <strong>Batas Lapor SPT Masa Unifikasi:</strong> Tgl <strong>20</strong> bulan berikutnya.
                </li>
              </ul>
              {taxReport && (
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs font-semibold tabular-nums">
                  Simulasi Periode {taxReport.month}: Dasar Jasa {formatRupiah(taxReport.pph23_base)} &rarr; Tarif 2% ={' '}
                  <span className="font-extrabold">{formatRupiah(Math.round((taxReport.pph23_base || 0) * 0.02))}</span>{' '}
                  | Tarif 4% (non-NPWP) ={' '}
                  <span className="font-extrabold">{formatRupiah(Math.round((taxReport.pph23_base || 0) * 0.04))}</span>
                </div>
              )}
            </div>

            {/* 3. Pajak Gaji / Upah */}
            <div className="rounded-xl border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold">
                  3. Pajak Gaji, Upah &amp; Ongkos Sopir — PPh Pasal 21 (PP 58/2023 — TER)
                </h4>
                <Badge variant="outline" className="font-mono text-[11px]">
                  Kode Billing: 411121-100
                </Badge>
              </div>
              <div className="rounded-lg bg-muted/60 border px-3 py-2 font-mono text-xs font-bold space-y-0.5">
                <div>&bull; Pegawai Tetap : PPh 21 = Penghasilan Bruto Bulanan &times; Tarif TER (0% – 34%)</div>
                <div>&bull; Pegawai Harian / Borongan (Sopir/Grogol/Ongkos) :</div>
                <div className="pl-4 font-normal">
                  - Upah &le; Rp450.000/hari &rarr; <strong>0%</strong> (bebas potong)
                </div>
                <div className="pl-4 font-normal">
                  - Upah &gt; Rp450.000 s/d Rp2.500.000/hari &rarr; <strong>0,5% &times; Upah Bruto Harian</strong>
                </div>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
                <li>
                  Untuk pegawai tetap status TK/0 dengan gaji &le; Rp5.400.000/bulan, tarif TER bulanan = <strong>0%</strong>{' '}
                  (nihil bayar, tetap dilaporkan dalam SPT Masa PPh 21).
                </li>
                <li>
                  <strong>Batas Setor:</strong> Tgl <strong>10</strong> bulan berikutnya &bull;{' '}
                  <strong>Batas Lapor SPT Masa PPh 21:</strong> Tgl <strong>20</strong> bulan berikutnya.
                </li>
              </ul>
              {taxReport && (
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs font-semibold tabular-nums">
                  Total Pos Gaji, Upah &amp; Ongkos Periode {taxReport.month}:{' '}
                  <span className="font-extrabold">{formatRupiah(taxReport.pph21_base)}</span>
                </div>
              )}
            </div>

            {/* 4. PPN 11% */}
            <div className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sky-800 dark:text-sky-300">
                  4. Pajak Pertambahan Nilai — PPN 11% (Khusus PKP)
                </h4>
                <Badge variant="outline" className="font-mono text-[11px]">
                  Kode Billing: 411211-100
                </Badge>
              </div>
              <div className="rounded-lg bg-background/80 border px-3 py-2 font-mono text-xs font-bold space-y-0.5">
                <div>&bull; PPN Keluaran = 11% &times; DPP (Harga Jual / Nilai Invoice)</div>
                <div>&bull; PPN Kurang Bayar = PPN Keluaran &minus; PPN Masukan (Faktur Pajak Pembelian)</div>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
                <li>
                  Hanya berlaku jika perusahaan sudah dikukuhkan sebagai <strong>PKP</strong> (omzet &gt; Rp4,8 Miliar/tahun
                  atau memilih menjadi PKP). Jika non-PKP, tidak memungut PPN.
                </li>
                <li>
                  <strong>Batas Setor &amp; Lapor SPT Masa PPN:</strong> Maksimal <strong>akhir bulan berikutnya</strong>.
                </li>
              </ul>
              {taxReport && (
                <div className="rounded-lg bg-sky-500/15 px-3 py-2 text-xs font-semibold tabular-nums">
                  Referensi jika PKP ({taxReport.month}): 11% &times; {formatRupiah(taxReport.dpp_ppn)} ={' '}
                  <span className="font-extrabold text-sky-800 dark:text-sky-300">
                    {formatRupiah(Math.round(taxReport.ppn_11 || 0))}
                  </span>
                </div>
              )}
            </div>

            {/* 5. PPh Badan Tarif Umum */}
            <div className="rounded-xl border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold">
                  5. PPh Badan Tarif Umum — Pasal 31E (11%) / Pasal 17 (22%)
                </h4>
                <Badge variant="outline" className="font-mono text-[11px]">
                  SPT Tahunan Badan (CV)
                </Badge>
              </div>
              <div className="rounded-lg bg-muted/60 border px-3 py-2 font-mono text-xs font-bold space-y-0.5">
                <div>&bull; Laba Bersih = Total Pemasukan &minus; Total Pengeluaran (Biaya Operasional)</div>
                <div>&bull; Estimasi PPh Badan Fasilitas UMKM (Pasal 31E) = 11% &times; Laba Bersih Fiskal</div>
              </div>
              <p className="text-xs text-muted-foreground">
                Digunakan apabila masa fasilitas PPh Final 0,5% (4 tahun untuk CV) sudah selesai atau omzet telah melebihi
                Rp4,8 Miliar/tahun. Biaya BBM Solar, Oli, Sparepart, Listrik, dan Gaji dapat dikurangkan dari penghasilan
                bruto (deductible expense) sesuai bukti/nota transaksi.
              </p>
              {taxReport && (
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs font-semibold tabular-nums">
                  Referensi Periode {taxReport.month}: Laba Bersih {formatRupiah(taxReport.net_profit)} &rarr; Estimasi
                  11% ={' '}
                  <span className="font-extrabold">
                    {formatRupiah(Math.max(0, Math.round((taxReport.net_profit || 0) * 0.11)))}
                  </span>
                </div>
              )}
            </div>

            {/* 6. Rumus Buku Kas & Kalender */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-3.5 space-y-1.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Rumus Buku Kas</h4>
                <div className="font-mono text-[11px] space-y-1 text-muted-foreground">
                  <div>&bull; Total Baris = QTY &times; Harga Satuan</div>
                  <div>&bull; Jumlah (Saldo) = Saldo Sebelumnya + Pemasukan &minus; Pengeluaran</div>
                  <div>&bull; Saldo Akhir = Saldo Awal + Total Pemasukan &minus; Total Pengeluaran</div>
                </div>
              </div>
              <div className="rounded-xl border p-3.5 space-y-1.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Kalender Pajak Bulanan</h4>
                <div className="text-[11px] space-y-1 text-muted-foreground">
                  <div>
                    &bull; <strong>Tgl 10:</strong> Batas setor PPh 21 &amp; PPh 23
                  </div>
                  <div>
                    &bull; <strong>Tgl 15:</strong> Batas setor PPh Final UMKM 0,5%
                  </div>
                  <div>
                    &bull; <strong>Tgl 20:</strong> Batas lapor SPT Masa PPh 21 &amp; PPh 23
                  </div>
                  <div>
                    &bull; <strong>Akhir Bulan:</strong> Batas setor &amp; lapor PPN (jika PKP)
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border bg-muted/30 p-3 text-[11px] text-muted-foreground">
              <strong>Catatan:</strong> Perhitungan di atas merupakan panduan referensi berdasarkan ketentuan perpajakan
              Indonesia (PP 55/2022, PP 58/2023, UU HPP). Selalu cocokan dengan status PKP, bukti potong, dan arahan
              Account Representative (AR) / konsultan pajak Anda saat pelaporan resmi di Coretax / DJP Online.
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={exportTaxFormulaTXT}>
                <Download className="h-4 w-4" />
                Unduh Catatan Rumus (.TXT)
              </Button>
              <Button type="button" onClick={() => setTaxGuideOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}

export default function AccountingPage() {
  return (
    <Suspense fallback={<AppLoader />}>
      <AccountingPageContent />
    </Suspense>
  );
}
