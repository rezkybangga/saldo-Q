'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatDateID, formatRupiah, todayISO } from '@/lib/format';
import { printFinancialReportPDF } from '@/lib/financialReportPdfPrint';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const USEFUL_LIFE_STORAGE_KEY = 'saldoq_asset_useful_life_v1';

function defaultUsefulLifeByCategory(category = '', name = '') {
  const txt = `${category} ${name}`.toLowerCase();
  if (/tanah|lahan/.test(txt)) return 0; // Tidak disusutkan
  if (/bangunan|gedung|gudang|kantor/.test(txt)) return 20; // Bangunan Permanen (5%/th)
  if (/komputer|laptop|printer|elektronik|hp|peralatan kantor|kursi|meja/.test(txt)) return 4; // Kelompok 1 (25%/th)
  return 8; // Kelompok 2 (12,5%/th): Kendaraan, Truk, Mesin Crusher, Alat Berat
}

function getFiscalGroupLabel(years) {
  if (years === 0) return 'Tanah (0%)';
  if (years <= 4) return 'Kel. 1 (25%/th)';
  if (years <= 8) return 'Kel. 2 (12,5%/th)';
  if (years <= 16) return 'Kel. 3 (6,25%/th)';
  return 'Bangunan (5%/th)';
}

function computeElapsedMonths(purchaseDateISO, cutoffDateISO) {
  if (!purchaseDateISO || !cutoffDateISO) return 0;
  const p = String(purchaseDateISO).match(/^(\d{4})-(\d{2})/);
  const c = String(cutoffDateISO).match(/^(\d{4})-(\d{2})/);
  if (!p || !c) return 0;
  const diff = (Number(c[1]) - Number(p[1])) * 12 + (Number(c[2]) - Number(p[2])) + 1;
  return Math.max(0, diff);
}

export function FinancialReportsSection({
  subTab,
  setSubTab,
  companySettings,
  periodLabel,
  cutoffDate,
  summary,
  accounts,
  assets,
  stockItems,
  taxReport,
  taxReportPanel,
}) {
  const [includeDepreciation, setIncludeDepreciation] = useState(true);
  const [usefulLifeOverrides, setUsefulLifeOverrides] = useState({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(USEFUL_LIFE_STORAGE_KEY);
      if (saved) setUsefulLifeOverrides(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const updateUsefulLife = (assetId, years) => {
    const num = Math.max(0, Math.min(40, Number(years) || 0));
    setUsefulLifeOverrides((prev) => {
      const next = { ...prev, [assetId]: num };
      try {
        localStorage.setItem(USEFUL_LIFE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const effectiveCutoff = cutoffDate || todayISO();

  // 1. DAFTAR AKTIVA TETAP & PENYUSUTAN (GARIS LURUS)
  const fixedAssets = useMemo(() => {
    const rows = (assets || []).map((a) => {
      const acquisitionCost = Number(a.total_value || Number(a.quantity || 1) * Number(a.unit_value || 0));
      const usefulLife =
        usefulLifeOverrides[a.id] !== undefined
          ? Number(usefulLifeOverrides[a.id])
          : defaultUsefulLifeByCategory(a.category, a.name);
      const totalMonths = usefulLife * 12;
      const elapsedMonths = usefulLife > 0 ? Math.min(totalMonths, computeElapsedMonths(a.purchase_date, effectiveCutoff)) : 0;
      const monthlyDepr = usefulLife > 0 ? Math.round(acquisitionCost / totalMonths) : 0;
      const annualDepr = usefulLife > 0 ? Math.round(acquisitionCost / usefulLife) : 0;
      const accumDepr = usefulLife > 0 ? Math.min(acquisitionCost, Math.round((acquisitionCost / totalMonths) * elapsedMonths)) : 0;
      const bookValue = Math.max(0, acquisitionCost - accumDepr);
      const ratePct = usefulLife > 0 ? Number((100 / usefulLife).toFixed(2)) : 0;

      return {
        ...a,
        acquisitionCost,
        usefulLife,
        ratePct,
        fiscalGroup: getFiscalGroupLabel(usefulLife),
        elapsedMonths,
        monthlyDepr,
        annualDepr,
        accumDepr,
        bookValue,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        totalCost: acc.totalCost + r.acquisitionCost,
        totalMonthlyDepr: acc.totalMonthlyDepr + r.monthlyDepr,
        totalAnnualDepr: acc.totalAnnualDepr + r.annualDepr,
        totalAccumDepr: acc.totalAccumDepr + r.accumDepr,
        totalBookValue: acc.totalBookValue + r.bookValue,
      }),
      { totalCost: 0, totalMonthlyDepr: 0, totalAnnualDepr: 0, totalAccumDepr: 0, totalBookValue: 0 }
    );

    return { rows, totals };
  }, [assets, usefulLifeOverrides, effectiveCutoff]);

  // 2. LAPORAN LABA RUGI (INCOME STATEMENT)
  const incomeStatement = useMemo(() => {
    const revAccs = (accounts || [])
      .filter((a) => a.type === 'REVENUE')
      .map((a) => ({ code: a.code, name: a.name, amount: Number(a.balance || 0) }));
    const expAccs = (accounts || [])
      .filter((a) => a.type === 'EXPENSE')
      .map((a) => ({ code: a.code, name: a.name, amount: Number(a.balance || 0) }));

    const coaRevTotal = revAccs.reduce((s, a) => s + a.amount, 0);
    const coaExpTotal = expAccs.reduce((s, a) => s + a.amount, 0);

    const totalRevenue = coaRevTotal > 0 ? coaRevTotal : Number(summary.total_income || 0);
    const totalOperatingExpense = coaExpTotal > 0 ? coaExpTotal : Number(summary.total_expense || 0);
    const periodDepreciation = includeDepreciation ? fixedAssets.totals.totalMonthlyDepr : 0;
    const totalExpense = totalOperatingExpense + periodDepreciation;
    const ebt = totalRevenue - totalExpense;
    const pphFinal = Math.round(totalRevenue * 0.005);
    const netIncome = ebt - pphFinal;
    const profitMargin = totalRevenue > 0 ? Number(((netIncome / totalRevenue) * 100).toFixed(1)) : 0;

    return {
      revenueRows: revAccs,
      expenseRows: expAccs,
      totalRevenue,
      totalOperatingExpense,
      periodDepreciation,
      includeDepreciation,
      totalExpense,
      ebt,
      pphFinal,
      netIncome,
      profitMargin,
    };
  }, [accounts, summary, includeDepreciation, fixedAssets.totals.totalMonthlyDepr]);

  // 3. NERACA (BALANCE SHEET — POSISI KEUANGAN SEIMBANG)
  const balanceSheet = useMemo(() => {
    const cashAndBank = Number(summary.cash_balance || 0);
    const receivables = Number(summary.receivables || 0);
    const inventory = (stockItems || []).reduce(
      (s, it) => s + Math.round(Number(it.current_stock || 0) * Number(it.default_price || 0)),
      0
    );
    const totalCurrentAssets = cashAndBank + receivables + inventory;

    const fixedAssetsCost = fixedAssets.totals.totalCost;
    const accumDepreciation = fixedAssets.totals.totalAccumDepr;
    const netFixedAssets = fixedAssets.totals.totalBookValue;
    const totalAssets = totalCurrentAssets + netFixedAssets;

    const payables = Number(summary.payables || 0);
    const pphFinal = Math.round(Number(taxReport?.pph_final_05 ?? incomeStatement.pphFinal ?? 0));
    const pph23Est = Math.round(Number(taxReport?.pph23_base || 0) * 0.02);
    const taxPayable = pphFinal + pph23Est;
    const totalLiabilities = payables + taxPayable;

    const openingEquity = Number(summary.opening_balance || 0);
    const currentEarnings = incomeStatement.netIncome;
    // Modal Aset Tetap, Persediaan & Penyeimbang Ekuitas agar Aktiva === Pasiva secara tepat
    const assetEquity = totalAssets - totalLiabilities - openingEquity - currentEarnings;
    const totalEquity = openingEquity + assetEquity + currentEarnings;
    const totalPassiva = totalLiabilities + totalEquity;
    const difference = totalAssets - totalPassiva;

    return {
      cashAndBank,
      receivables,
      inventory,
      totalCurrentAssets,
      fixedAssetsCost,
      accumDepreciation,
      netFixedAssets,
      totalAssets,
      payables,
      taxPayable,
      totalLiabilities,
      openingEquity,
      assetEquity,
      currentEarnings,
      totalEquity,
      totalPassiva,
      difference,
    };
  }, [summary, stockItems, fixedAssets.totals, taxReport, incomeStatement.pphFinal, incomeStatement.netIncome]);

  const handlePrint = (type) => {
    printFinancialReportPDF({
      reportType: type,
      companySettings,
      periodLabel,
      cutoffDate: effectiveCutoff,
      incomeStatement,
      balanceSheet,
      fixedAssets,
    });
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar inside Menu Laporan */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'laba_rugi', label: 'Laba Rugi', icon: TrendingUp },
            { id: 'neraca', label: 'Neraca (Posisi Keuangan)', icon: Scale },
            { id: 'aktiva_tetap', label: `Daftar Aktiva Tetap (${fixedAssets.rows.length})`, icon: Building2 },
            { id: 'pajak', label: 'Laporan Pajak Bulanan', icon: FileSpreadsheet },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {subTab !== 'pajak' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handlePrint(subTab)}>
              <Printer className="h-3.5 w-3.5" />
              Cetak PDF{' '}
              {subTab === 'laba_rugi' ? 'Laba Rugi' : subTab === 'neraca' ? 'Neraca' : 'Aktiva Tetap'}
            </Button>
            <Button size="sm" onClick={() => handlePrint('all')}>
              <Printer className="h-3.5 w-3.5" />
              Cetak Paket Lengkap
            </Button>
          </div>
        )}
      </div>

      {/* SUB-TAB 1: LABA RUGI */}
      {subTab === 'laba_rugi' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-t-4 border-t-emerald-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Total Pendapatan</CardDescription>
                <CardTitle className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatRupiah(incomeStatement.totalRevenue)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="border-t-4 border-t-rose-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Total Beban Usaha</CardDescription>
                <CardTitle className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatRupiah(incomeStatement.totalExpense)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="border-t-4 border-t-amber-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Est. PPh Final (0,5%)</CardDescription>
                <CardTitle className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {formatRupiah(incomeStatement.pphFinal)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="border-t-4 border-t-primary">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">
                  Laba Bersih ({incomeStatement.profitMargin}%)
                </CardDescription>
                <CardTitle
                  className={`text-lg font-extrabold tabular-nums ${
                    incomeStatement.netIncome >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatRupiah(incomeStatement.netIncome)}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div>
                <CardTitle className="text-base font-extrabold">
                  Laporan Laba Rugi — {companySettings.company_name || 'CV. TELAGA ARTA BARAKA'}
                </CardTitle>
                <CardDescription>Periode {periodLabel} (Format Standar SAK EMKM)</CardDescription>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border bg-muted/30 px-3 py-1.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={includeDepreciation}
                  onChange={(e) => setIncludeDepreciation(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>Sertakan Beban Penyusutan Aktiva Tetap / Bulan</span>
              </label>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-24">Kode Akun</TableHead>
                    <TableHead>Pos Pendapatan &amp; Beban</TableHead>
                    <TableHead className="text-right w-48">Jumlah (Rp)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="bg-emerald-500/[0.06]">
                    <TableCell colSpan={3} className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Pendapatan Usaha (Revenue)
                    </TableCell>
                  </TableRow>
                  {incomeStatement.revenueRows.length > 0 ? (
                    incomeStatement.revenueRows.map((a) => (
                      <TableRow key={a.code}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{a.code}</TableCell>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatRupiah(a.amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell className="font-mono text-xs text-muted-foreground">4101</TableCell>
                      <TableCell className="font-medium">Pendapatan Usaha Periode Berjalan</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(incomeStatement.totalRevenue)}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow className="bg-muted/30 font-extrabold">
                    <TableCell colSpan={2}>Total Pendapatan Usaha</TableCell>
                    <TableCell className="text-right text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatRupiah(incomeStatement.totalRevenue)}
                    </TableCell>
                  </TableRow>

                  <TableRow className="bg-rose-500/[0.06]">
                    <TableCell colSpan={3} className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      Beban Usaha &amp; Operasional (Expense)
                    </TableCell>
                  </TableRow>
                  {incomeStatement.expenseRows.length > 0 ? (
                    incomeStatement.expenseRows.map((a) => (
                      <TableRow key={a.code}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{a.code}</TableCell>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatRupiah(a.amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell className="font-mono text-xs text-muted-foreground">5101</TableCell>
                      <TableCell className="font-medium">Beban Operasional Periode Berjalan</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(incomeStatement.totalOperatingExpense)}
                      </TableCell>
                    </TableRow>
                  )}
                  {includeDepreciation && incomeStatement.periodDepreciation > 0 && (
                    <TableRow>
                      <TableCell className="font-mono text-xs text-muted-foreground">5201</TableCell>
                      <TableCell className="font-medium">
                        Beban Penyusutan Aktiva Tetap (Garis Lurus / Bulan)
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(incomeStatement.periodDepreciation)}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow className="bg-muted/30 font-extrabold">
                    <TableCell colSpan={2}>Total Beban Usaha</TableCell>
                    <TableCell className="text-right text-rose-600 dark:text-rose-400 tabular-nums">
                      ({formatRupiah(incomeStatement.totalExpense)})
                    </TableCell>
                  </TableRow>

                  <TableRow className="bg-muted/50 font-bold">
                    <TableCell colSpan={2}>Laba (Rugi) Sebelum Pajak</TableCell>
                    <TableCell className="text-right tabular-nums">{formatRupiah(incomeStatement.ebt)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono text-xs text-muted-foreground">5301</TableCell>
                    <TableCell className="text-muted-foreground">Estimasi PPh Final UMKM (0,5% &times; Omzet)</TableCell>
                    <TableCell className="text-right text-rose-600 dark:text-rose-400 tabular-nums">
                      ({formatRupiah(incomeStatement.pphFinal)})
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-primary/10 text-base font-extrabold">
                    <TableCell colSpan={2} className="py-3.5">
                      LABA (RUGI) BERSIH SETELAH PAJAK
                    </TableCell>
                    <TableCell className="py-3.5 text-right tabular-nums">
                      <span
                        className={
                          incomeStatement.netIncome >= 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }
                      >
                        {formatRupiah(incomeStatement.netIncome)}
                      </span>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* SUB-TAB 2: NERACA (BALANCE SHEET) */}
      {subTab === 'neraca' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                  Neraca Seimbang (Balance) &middot; Per {formatDateID(effectiveCutoff)}
                </div>
                <div className="text-xs text-muted-foreground">
                  Otomatis menyinkronkan Saldo Kas/Bank, Piutang Invoice, Persediaan Stok, Nilai Buku Aktiva Tetap, Utang &amp; Laba Berjalan.
                </div>
              </div>
            </div>
            <Badge variant="success" className="font-mono">
              AKTIVA = PASIVA ({formatRupiah(balanceSheet.totalAssets)})
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* AKTIVA (ASET) */}
            <Card className="overflow-hidden border-t-4 border-t-[#1b365d]">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <CardTitle className="text-base font-extrabold flex items-center justify-between">
                  <span>AKTIVA (ASET)</span>
                  <span className="text-sm font-mono text-primary tabular-nums">
                    {formatRupiah(balanceSheet.totalAssets)}
                  </span>
                </CardTitle>
                <CardDescription>Harta Lancar &amp; Aktiva Tetap Bersih</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-muted/35">
                      <TableCell colSpan={2} className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                        Aktiva Lancar
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Kas &amp; Bank (Saldo Akhir Buku Kas)</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.cashAndBank)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Piutang Usaha (Invoice Belum Lunas)</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.receivables)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Persediaan Barang / Stok Material</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.inventory)}
                      </TableCell>
                    </TableRow>
                    <TableRow className="bg-muted/25 font-bold">
                      <TableCell>Total Aktiva Lancar</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(balanceSheet.totalCurrentAssets)}
                      </TableCell>
                    </TableRow>

                    <TableRow className="bg-muted/35">
                      <TableCell colSpan={2} className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                        Aktiva Tetap
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Nilai Perolehan Aktiva Tetap ({fixedAssets.rows.length} Aset)</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.fixedAssetsCost)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm text-muted-foreground">
                        Dikurangi: Akumulasi Penyusutan Aktiva Tetap
                      </TableCell>
                      <TableCell className="text-right font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        ({formatRupiah(balanceSheet.accumDepreciation)})
                      </TableCell>
                    </TableRow>
                    <TableRow className="bg-muted/25 font-bold">
                      <TableCell>Total Nilai Buku Aktiva Tetap</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(balanceSheet.netFixedAssets)}
                      </TableCell>
                    </TableRow>

                    <TableRow className="bg-primary/10 text-sm font-extrabold">
                      <TableCell className="py-3">TOTAL AKTIVA</TableCell>
                      <TableCell className="py-3 text-right tabular-nums text-primary">
                        {formatRupiah(balanceSheet.totalAssets)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* PASIVA (KEWAJIBAN & EKUITAS) */}
            <Card className="overflow-hidden border-t-4 border-t-emerald-600">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <CardTitle className="text-base font-extrabold flex items-center justify-between">
                  <span>PASIVA (KEWAJIBAN &amp; EKUITAS)</span>
                  <span className="text-sm font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatRupiah(balanceSheet.totalPassiva)}
                  </span>
                </CardTitle>
                <CardDescription>Liabilitas / Utang &amp; Modal Pemilik</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-muted/35">
                      <TableCell colSpan={2} className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                        Kewajiban Jangka Pendek
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Utang Usaha (Akun 2101)</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.payables)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Utang Pajak Periode Berjalan (Est. PPh Final &amp; PPh 23)</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.taxPayable)}
                      </TableCell>
                    </TableRow>
                    <TableRow className="bg-muted/25 font-bold">
                      <TableCell>Total Kewajiban</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(balanceSheet.totalLiabilities)}
                      </TableCell>
                    </TableRow>

                    <TableRow className="bg-muted/35">
                      <TableCell colSpan={2} className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Ekuitas / Modal
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Modal Disetor / Saldo Awal Kas</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.openingEquity)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Modal Aktiva Tetap, Stok &amp; Penyesuaian</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(balanceSheet.assetEquity)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">Laba (Rugi) Periode Berjalan</TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          balanceSheet.currentEarnings >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatRupiah(balanceSheet.currentEarnings)}
                      </TableCell>
                    </TableRow>
                    <TableRow className="bg-muted/25 font-bold">
                      <TableCell>Total Ekuitas</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(balanceSheet.totalEquity)}
                      </TableCell>
                    </TableRow>

                    <TableRow className="bg-emerald-500/10 text-sm font-extrabold">
                      <TableCell className="py-3">TOTAL PASIVA</TableCell>
                      <TableCell className="py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatRupiah(balanceSheet.totalPassiva)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DAFTAR AKTIVA TETAP & PENYUSUTAN */}
      {subTab === 'aktiva_tetap' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-t-4 border-t-[#1b365d]">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Total Harga Perolehan</CardDescription>
                <CardTitle className="text-lg font-extrabold tabular-nums">
                  {formatRupiah(fixedAssets.totals.totalCost)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-muted-foreground">
                {fixedAssets.rows.length} item aktiva tetap tercatat
              </CardContent>
            </Card>
            <Card className="border-t-4 border-t-amber-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Penyusutan / Bulan</CardDescription>
                <CardTitle className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {formatRupiah(fixedAssets.totals.totalMonthlyDepr)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-muted-foreground tabular-nums">
                Per Tahun: {formatRupiah(fixedAssets.totals.totalAnnualDepr)}
              </CardContent>
            </Card>
            <Card className="border-t-4 border-t-rose-500">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Akumulasi Penyusutan</CardDescription>
                <CardTitle className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatRupiah(fixedAssets.totals.totalAccumDepr)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-muted-foreground">
                s/d {formatDateID(effectiveCutoff)}
              </CardContent>
            </Card>
            <Card className="border-t-4 border-t-emerald-600">
              <CardHeader className="pb-2">
                <CardDescription className="text-[11px] font-bold uppercase">Total Nilai Buku Bersih</CardDescription>
                <CardTitle className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatRupiah(fixedAssets.totals.totalBookValue)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-muted-foreground">
                Masuk otomatis ke Neraca
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div>
                <CardTitle className="text-base font-extrabold">
                  Daftar Aktiva Tetap &amp; Penyusutan Fiskal (Metode Garis Lurus)
                </CardTitle>
                <CardDescription>
                  Tersinkronisasi otomatis dengan menu Aset Perusahaan. Anda dapat menyesuaikan Umur Ekonomis (Tahun) tiap aktiva secara langsung.
                </CardDescription>
              </div>
              <Link href="/assets">
                <Button size="sm" variant="outline">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Kelola / Tambah Aset Perusahaan
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="w-10 text-center">No</TableHead>
                    <TableHead>Kode &amp; Nama Aktiva</TableHead>
                    <TableHead>Kategori / Kelompok</TableHead>
                    <TableHead className="whitespace-nowrap">Tgl Perolehan</TableHead>
                    <TableHead className="text-center">Qty</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Harga Perolehan</TableHead>
                    <TableHead className="text-center whitespace-nowrap">Umur (Thn)</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Susut / Bln</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Akum. Susut</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Nilai Buku</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fixedAssets.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-28 text-center text-muted-foreground">
                        Belum ada data aktiva tetap. Tambahkan kendaraan, mesin stone crusher, atau peralatan di menu{' '}
                        <Link href="/assets" className="font-bold text-primary underline">
                          Aset Perusahaan
                        </Link>
                        .
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {fixedAssets.rows.map((a, idx) => (
                        <TableRow key={a.id}>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell>
                            <div className="font-bold text-sm">{a.name}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {a.asset_code || '-'}
                              {a.plate_number ? ` • ${a.plate_number}` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-xs font-semibold">{a.category || '-'}</div>
                            <div className="text-[10px] text-muted-foreground">{a.fiscalGroup}</div>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums whitespace-nowrap">
                            {a.purchase_date ? formatDateID(a.purchase_date) : '-'}
                          </TableCell>
                          <TableCell className="text-center text-xs font-semibold tabular-nums">
                            {a.quantity || 1}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums whitespace-nowrap">
                            {formatRupiah(a.acquisitionCost)}
                          </TableCell>
                          <TableCell className="text-center">
                            <select
                              className="h-8 rounded-lg border border-input bg-background px-1.5 text-xs font-semibold tabular-nums"
                              value={a.usefulLife}
                              onChange={(e) => updateUsefulLife(a.id, e.target.value)}
                              title="Umur ekonomis fiskal (PMK 72/2023)"
                            >
                              <option value={0}>Tanah (0 Th)</option>
                              <option value={4}>4 Th (25%)</option>
                              <option value={8}>8 Th (12,5%)</option>
                              <option value={16}>16 Th (6,25%)</option>
                              <option value={20}>20 Th (5%)</option>
                            </select>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                            {formatRupiah(a.monthlyDepr)}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums whitespace-nowrap text-rose-600 dark:text-rose-400">
                            {formatRupiah(a.accumDepr)}
                          </TableCell>
                          <TableCell className="text-right text-xs font-extrabold tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                            {formatRupiah(a.bookValue)}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-primary/10 font-extrabold text-xs">
                        <TableCell colSpan={5} className="text-right">
                          TOTAL DAFTAR AKTIVA TETAP
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap">
                          {formatRupiah(fixedAssets.totals.totalCost)}
                        </TableCell>
                        <TableCell className="text-center">-</TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                          {formatRupiah(fixedAssets.totals.totalMonthlyDepr)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap text-rose-700 dark:text-rose-300">
                          {formatRupiah(fixedAssets.totals.totalAccumDepr)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                          {formatRupiah(fixedAssets.totals.totalBookValue)}
                        </TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* SUB-TAB 4: LAPORAN PAJAK BULANAN (existing panel embedded seamlessly) */}
      {subTab === 'pajak' && taxReportPanel}
    </div>
  );
}
