'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Plus, Receipt, Trash2 } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatRupiah, todayISO } from '@/lib/format';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { TransactionFormModal } from '@/components/TransactionFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function AccountingPage() {
  const { txRefreshCounter } = useApp();
  const [tab, setTab] = useState('transactions');
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState('INCOME');
  const [receiptPreview, setReceiptPreview] = useState(null);

  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accForm, setAccForm] = useState({ code: '', name: '', type: 'EXPENSE', description: '' });

  const loadAll = useCallback(async () => {
    try {
      const [accData, txData] = await Promise.all([
        apiFetch('/api/accounts'),
        apiFetch(`/api/transactions?tx_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
      ]);
      setAccounts(accData || []);
      setTransactions(txData || []);
    } catch {
      // handled
    }
  }, [filterType, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll, txRefreshCounter]);

  const deleteTransaction = async (id) => {
    if (!confirm('Yakin ingin menghapus transaksi akuntansi ini?')) return;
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
    const headers = ['No Transaksi', 'Tanggal', 'Tipe', 'Debit', 'Kredit', 'Relasi', 'Nominal', 'Keterangan', 'Referensi'];
    const rows = transactions.map((t) => [
      t.tx_number,
      t.tx_date,
      t.tx_type,
      `${t.debit_account_code} ${t.debit_account_name}`,
      `${t.credit_account_code} ${t.credit_account_name}`,
      t.contact_name || '-',
      t.amount,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${(t.reference || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jurnal-akuntansi-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notifyAlert('success', 'Laporan CSV akuntansi berhasil diunduh!', 'Ekspor Berhasil');
  };

  const totalIncome = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const revenueAccounts = accounts.filter((a) => a.type === 'REVENUE');
  const expenseAccounts = accounts.filter((a) => a.type === 'EXPENSE');
  const totalRevenueReport = revenueAccounts.reduce((s, a) => s + a.balance, 0);
  const totalExpenseReport = expenseAccounts.reduce((s, a) => s + a.balance, 0);

  return (
    <ProtectedPage menuId="accounting">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Akuntansi &amp; Buku Kas</h1>
            <p className="text-sm text-muted-foreground">
              Jurnal debit/kredit, bukti struk foto/kamera, daftar akun perkiraan (COA), dan laporan laba rugi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button
              variant="success"
              size="sm"
              onClick={() => {
                setTxModalType('INCOME');
                setTxModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Pemasukan
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setTxModalType('EXPENSE');
                setTxModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Pengeluaran
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setTxModalType('TRANSFER');
                setTxModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Transfer Kas
            </Button>
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="transactions">Jurnal Transaksi ({transactions.length})</TabsTrigger>
            <TabsTrigger value="accounts">Akun Perkiraan / COA ({accounts.length})</TabsTrigger>
            <TabsTrigger value="report">Laporan Laba Rugi</TabsTrigger>
          </TabsList>

          <TabsContent value="transactions" className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2 flex-1 min-w-[240px]">
                    <Input
                      className="max-w-xs"
                      placeholder="Cari nomor, keterangan, relasi..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select
                      className="flex h-10 rounded-xl border border-input bg-background px-3 py-2 text-sm"
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                    >
                      <option value="">Semua Tipe</option>
                      <option value="INCOME">Pemasukan</option>
                      <option value="EXPENSE">Pengeluaran</option>
                      <option value="TRANSFER">Transfer</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-bold tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400">Masuk: {formatRupiah(totalIncome)}</span>
                    <span className="text-rose-600 dark:text-rose-400">Keluar: {formatRupiah(totalExpense)}</span>
                  </div>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal &amp; Nomor</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Akun Debit &rarr; Kredit</TableHead>
                      <TableHead>Keterangan</TableHead>
                      <TableHead>Struk</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="text-center">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                          Belum ada transaksi akuntansi.
                        </TableCell>
                      </TableRow>
                    ) : (
                      transactions.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell>
                            <div className="font-bold text-xs">{t.tx_number}</div>
                            <div className="text-xs text-muted-foreground">{formatDateID(t.tx_date)}</div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                t.tx_type === 'INCOME'
                                  ? 'success'
                                  : t.tx_type === 'EXPENSE'
                                  ? 'destructive'
                                  : 'info'
                              }
                            >
                              {t.tx_type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold">
                              D: {t.debit_account_code} {t.debit_account_name}
                            </div>
                            <div className="text-muted-foreground">
                              K: {t.credit_account_code} {t.credit_account_name}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold">{t.description}</div>
                            {(t.contact_name || t.reference) && (
                              <div className="text-xs text-muted-foreground">
                                {t.contact_name ? `${t.contact_name} ` : ''}
                                {t.reference ? `• Ref: ${t.reference}` : ''}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {t.receipt_image ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setReceiptPreview(t)}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Lihat
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                            {formatRupiah(t.amount)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => deleteTransaction(t.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="accounts" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Daftar Akun Perkiraan (Chart of Accounts)</CardTitle>
                  <CardDescription>Saldo berjalan otomatis dihitung dari jurnal transaksi</CardDescription>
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
                        <TableCell>
                          <Badge variant="outline">{acc.type}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{acc.description || '-'}</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatRupiah(acc.balance)}
                        </TableCell>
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

          <TabsContent value="report">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-emerald-600 dark:text-emerald-400">Pendapatan (Revenue)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {revenueAccounts.map((a) => (
                    <div key={a.id} className="flex items-center justify-between border-b py-2 text-sm">
                      <span>
                        {a.code} — {a.name}
                      </span>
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
                      <span>
                        {a.code} — {a.name}
                      </span>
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
                      Laba / Rugi Bersih Operasional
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

      <TransactionFormModal
        open={txModalOpen}
        onOpenChange={setTxModalOpen}
        defaultType={txModalType}
        onSaved={loadAll}
      />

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
              <Button type="button" variant="outline" onClick={() => setAccModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan Akun</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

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
