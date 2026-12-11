'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  FileSpreadsheet,
  Images,
  Landmark,
  MailCheck,
  MapPin,
  Plus,
  RefreshCw,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatNumberID, formatRupiah } from '@/lib/format';
import { useApp } from './AppProvider';
import { CashflowChart } from './CashflowChart';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

export function DashboardView() {
  const { openQuickTx, txRefreshCounter, canAccess } = useApp();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    total_income: 0,
    total_expense: 0,
    net_profit: 0,
    cash_balance: 0,
    receivables: 0,
    payables: 0,
    total_contacts: 0,
    total_docs: 0,
    total_photos: 0,
    total_letters: 0,
    monthly_series: [],
  });
  const [recentTx, setRecentTx] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [fleetData, setFleetData] = useState({ vehicles: [], drivers: [] });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [sumData, txData, stkData, fltData] = await Promise.all([
        apiFetch('/api/accounting/summary', { notifyError: false }),
        apiFetch('/api/transactions', { notifyError: false }),
        apiFetch('/api/stock/items', { notifyError: false }),
        apiFetch('/api/fleet', { notifyError: false }),
      ]);
      if (sumData) setSummary(sumData);
      setRecentTx((txData || []).slice(-6).reverse());
      setStockItems(stkData || []);
      if (fltData) setFleetData(fltData);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, txRefreshCounter]);

  const totalStockQty = stockItems.reduce((s, it) => s + Number(it.current_stock || 0), 0);
  const deliveringTrucks = (fleetData.vehicles || []).filter((v) => v.dispatch_status === 'DELIVERING').length;
  const standbyTrucks = (fleetData.vehicles || []).filter((v) => v.dispatch_status !== 'DELIVERING').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Dashboard Bisnis</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan kas akuntansi, stok koral stone crusher, armada truk &amp; driver, serta dokumen bisnis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </Button>
          {canAccess('accounting') && (
            <Button size="sm" onClick={() => openQuickTx('INCOME')}>
              <Plus className="h-4 w-4" />
              Catat Transaksi
            </Button>
          )}
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-t-4 border-t-sky-500">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-bold uppercase tracking-wider">
                Saldo Kas &amp; Bank
              </CardDescription>
              <Landmark className="h-4 w-4 text-sky-500" />
            </div>
            <CardTitle className="text-2xl font-extrabold tabular-nums">
              {formatRupiah(summary.cash_balance)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Akun Kas Utama &amp; Bank Operasional</CardContent>
        </Card>

        <Card className="border-t-4 border-t-emerald-500">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-bold uppercase tracking-wider">
                Total Pemasukan
              </CardDescription>
              <ArrowUpRight className="h-4 w-4 text-emerald-500" />
            </div>
            <CardTitle className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatRupiah(summary.total_income)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Akumulasi pendapatan tercatat</CardContent>
        </Card>

        <Card className="border-t-4 border-t-rose-500">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-bold uppercase tracking-wider">
                Total Pengeluaran
              </CardDescription>
              <ArrowDownRight className="h-4 w-4 text-rose-500" />
            </div>
            <CardTitle className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
              {formatRupiah(summary.total_expense)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Akumulasi beban &amp; belanja</CardContent>
        </Card>

        <Card className="border-t-4 border-t-primary">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-bold uppercase tracking-wider">
                Laba / Rugi Bersih
              </CardDescription>
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
            <CardTitle
              className={`text-2xl font-extrabold tabular-nums ${
                summary.net_profit < 0 ? 'text-destructive' : ''
              }`}
            >
              {formatRupiah(summary.net_profit)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            Piutang Invoice: {formatRupiah(summary.receivables)}
          </CardContent>
        </Card>
      </div>

      {/* Operational Quick Tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Link href="/stock" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <Boxes className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <div className="text-xl font-extrabold tabular-nums">{formatNumberID(totalStockQty)}</div>
              <div className="text-xs font-bold">Stok Material ({stockItems.length})</div>
              <div className="text-[11px] text-muted-foreground">Koral &amp; timbangan</div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/fleet" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <Truck className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div className="text-xl font-extrabold tabular-nums">
                {deliveringTrucks} / {(fleetData.vehicles || []).length}
              </div>
              <div className="text-xs font-bold">Armada Mengirim</div>
              <div className="text-[11px] text-muted-foreground">{standbyTrucks} truk standby</div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/contacts" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <MapPin className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <div className="text-xl font-extrabold tabular-nums">{summary.total_contacts}</div>
              <div className="text-xs font-bold">Data Customer</div>
              <div className="text-[11px] text-muted-foreground">Pelanggan &amp; Vendor</div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/documents?type=INVOICE" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <FileSpreadsheet className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div className="text-xl font-extrabold tabular-nums">{summary.total_docs}</div>
              <div className="text-xs font-bold">Penjualan</div>
              <div className="text-[11px] text-muted-foreground">Nota, Kwitansi &amp; Invoice</div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/gallery" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <Images className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              <div className="text-xl font-extrabold tabular-nums">{summary.total_photos}</div>
              <div className="text-xs font-bold">Gallery Kerja</div>
              <div className="text-[11px] text-muted-foreground">Bukti foto lapangan</div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/esurat" className="group">
          <Card className="h-full transition hover:border-primary/50 hover:shadow-md">
            <CardContent className="p-4 space-y-1">
              <MailCheck className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              <div className="text-xl font-extrabold tabular-nums">{summary.total_letters}</div>
              <div className="text-xs font-bold">Dokumen e-Surat</div>
              <div className="text-[11px] text-muted-foreground">Jalan, Penawaran, PKS</div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Cashflow Chart + Recent Transactions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Grafik Arus Kas Bulanan</CardTitle>
            <CardDescription>Perbandingan Pemasukan vs Pengeluaran 6 bulan terakhir</CardDescription>
          </CardHeader>
          <CardContent>
            <CashflowChart series={summary.monthly_series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base">Transaksi Akuntansi Terbaru</CardTitle>
              <CardDescription>6 catatan jurnal kas terakhir</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/accounting">Lihat Semua</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentTx.length === 0 ? (
              <div className="flex h-44 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
                Belum ada transaksi tercatat.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Tipe</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTx.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateID(tx.tx_date)}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold line-clamp-1">{tx.description}</div>
                        <div className="text-[11px] text-muted-foreground">{tx.tx_number}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tx.tx_type === 'INCOME'
                              ? 'success'
                              : tx.tx_type === 'EXPENSE'
                              ? 'destructive'
                              : 'info'
                          }
                        >
                          {tx.tx_type === 'INCOME' ? 'Masuk' : tx.tx_type === 'EXPENSE' ? 'Keluar' : 'Saldo Awal'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                        {formatRupiah(tx.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
