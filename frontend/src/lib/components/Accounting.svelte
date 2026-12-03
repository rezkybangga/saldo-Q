<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { formatRupiah, formatDateID, todayISO } from '../utils/format.js';

  let tab = 'transactions'; // 'transactions' | 'accounts' | 'report'
  let transactions = [];
  let accounts = [];
  let contacts = [];
  let filterType = '';
  let search = '';

  let showTxModal = false;
  let showAccModal = false;

  let txForm = {
    tx_date: todayISO(),
    tx_type: 'INCOME',
    debit_account_id: '',
    credit_account_id: '',
    contact_id: '',
    amount: '',
    description: '',
    reference: '',
  };

  let accForm = {
    code: '',
    name: '',
    type: 'EXPENSE',
    description: '',
  };

  onMount(loadAll);

  async function loadAll() {
    try {
      const [accData, txData, contactData] = await Promise.all([
        apiFetch('/api/accounts'),
        apiFetch(`/api/transactions?tx_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
      ]);
      accounts = accData || [];
      transactions = txData || [];
      contacts = contactData || [];
      applyDefaultAccounts('INCOME');
    } catch {
      // handled
    }
  }

  async function loadTransactions() {
    try {
      transactions = (await apiFetch(`/api/transactions?tx_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`)) || [];
    } catch {
      // handled
    }
  }

  function applyDefaultAccounts(type) {
    if (!accounts.length) return;
    const cashOrBank = accounts.find((a) => a.code === '1102') || accounts.find((a) => a.type === 'ASSET');
    const revenue = accounts.find((a) => a.type === 'REVENUE');
    const expense = accounts.find((a) => a.type === 'EXPENSE');
    const cash = accounts.find((a) => a.code === '1101') || cashOrBank;

    if (type === 'INCOME') {
      txForm.debit_account_id = cashOrBank?.id || '';
      txForm.credit_account_id = revenue?.id || '';
    } else if (type === 'EXPENSE') {
      txForm.debit_account_id = expense?.id || '';
      txForm.credit_account_id = cashOrBank?.id || '';
    } else {
      txForm.debit_account_id = cashOrBank?.id || '';
      txForm.credit_account_id = cash?.id || '';
    }
  }

  function openTxModal(type = 'INCOME') {
    txForm = {
      tx_date: todayISO(),
      tx_type: type,
      debit_account_id: '',
      credit_account_id: '',
      contact_id: '',
      amount: '',
      description: '',
      reference: '',
    };
    applyDefaultAccounts(type);
    showTxModal = true;
  }

  async function saveTransaction() {
    const amountNum = Number(txForm.amount);
    if (!txForm.debit_account_id || !txForm.credit_account_id || amountNum <= 0 || !txForm.description.trim()) {
      alerts.error('Akun debit, kredit, nominal (> 0), dan keterangan wajib diisi.', 'Validasi Transaksi');
      return;
    }

    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: {
          tx_date: txForm.tx_date,
          tx_type: txForm.tx_type,
          debit_account_id: Number(txForm.debit_account_id),
          credit_account_id: Number(txForm.credit_account_id),
          contact_id: txForm.contact_id ? Number(txForm.contact_id) : null,
          amount: amountNum,
          description: txForm.description,
          reference: txForm.reference,
        },
        notifySuccess: true,
        successTitle: 'Transaksi Tercatat',
        errorTitle: 'Gagal Mencatat Transaksi',
      });
      showTxModal = false;
      await loadAll();
    } catch {
      // alert shown
    }
  }

  async function deleteTransaction(id) {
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
  }

  async function saveAccount() {
    if (!accForm.code.trim() || !accForm.name.trim()) {
      alerts.error('Kode dan nama akun perkiraan wajib diisi.', 'Validasi Akun');
      return;
    }
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: accForm,
        notifySuccess: true,
        successTitle: 'Akun Ditambahkan',
      });
      showAccModal = false;
      accForm = { code: '', name: '', type: 'EXPENSE', description: '' };
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteAccount(id) {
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
  }

  function exportCSV() {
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
    alerts.success('Laporan CSV akuntansi berhasil diunduh!', 'Ekspor Berhasil');
  }

  $: totalIncome = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  $: totalExpense = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  $: revenueAccounts = accounts.filter((a) => a.type === 'REVENUE');
  $: expenseAccounts = accounts.filter((a) => a.type === 'EXPENSE');
  $: totalRevenueReport = revenueAccounts.reduce((s, a) => s + a.balance, 0);
  $: totalExpenseReport = expenseAccounts.reduce((s, a) => s + a.balance, 0);
</script>

<div class="page-header no-print">
  <div>
    <h1 class="page-title">Akuntansi &amp; Buku Kas</h1>
    <p class="page-subtitle">Jurnal transaksi debit/kredit, daftar akun perkiraan (COA), dan laporan laba rugi.</p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline" on:click={exportCSV}>Ekspor CSV</button>
    <button class="btn btn-success" on:click={() => openTxModal('INCOME')}>+ Pemasukan</button>
    <button class="btn btn-danger" on:click={() => openTxModal('EXPENSE')}>+ Pengeluaran</button>
    <button class="btn btn-primary" on:click={() => openTxModal('TRANSFER')}>+ Transfer Kas</button>
  </div>
</div>

<div class="tabs no-print">
  <button class="tab-btn" class:active={tab === 'transactions'} on:click={() => (tab = 'transactions')}>
    Jurnal Transaksi ({transactions.length})
  </button>
  <button class="tab-btn" class:active={tab === 'accounts'} on:click={() => (tab = 'accounts')}>
    Akun Perkiraan / COA ({accounts.length})
  </button>
  <button class="tab-btn" class:active={tab === 'report'} on:click={() => (tab = 'report')}>
    Laporan Laba Rugi
  </button>
</div>

{#if tab === 'transactions'}
  <div class="card" style="margin-bottom:16px;">
    <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between; margin-bottom:14px;">
      <div style="display:flex; gap:8px; flex-wrap:wrap; flex:1; min-width:240px;">
        <input
          class="input"
          style="max-width:280px;"
          type="text"
          placeholder="Cari nomor, keterangan, relasi..."
          bind:value={search}
          on:input={loadTransactions}
        />
        <select class="select" style="max-width:180px;" bind:value={filterType} on:change={loadTransactions}>
          <option value="">Semua Tipe</option>
          <option value="INCOME">Pemasukan</option>
          <option value="EXPENSE">Pengeluaran</option>
          <option value="TRANSFER">Transfer</option>
        </select>
      </div>
      <div style="display:flex; gap:16px; font-size:0.86rem; font-weight:700;">
        <span style="color:#16a34a;">Masuk: {formatRupiah(totalIncome)}</span>
        <span style="color:#dc2626;">Keluar: {formatRupiah(totalExpense)}</span>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>No. &amp; Tanggal</th>
            <th>Tipe</th>
            <th>Akun Debit &rarr; Kredit</th>
            <th>Relasi</th>
            <th>Keterangan</th>
            <th style="text-align:right;">Nominal</th>
            <th style="text-align:center;">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {#if transactions.length === 0}
            <tr><td colspan="7" style="text-align:center; padding:32px; color:#64748b;">Belum ada data transaksi.</td></tr>
          {:else}
            {#each transactions as t}
              <tr>
                <td>
                  <div style="font-weight:700;">{t.tx_number}</div>
                  <div style="font-size:0.76rem; color:#64748b;">{formatDateID(t.tx_date)}</div>
                </td>
                <td>
                  {#if t.tx_type === 'INCOME'}
                    <span class="badge badge-success">Pemasukan</span>
                  {:else if t.tx_type === 'EXPENSE'}
                    <span class="badge badge-danger">Pengeluaran</span>
                  {:else}
                    <span class="badge badge-info">Transfer</span>
                  {/if}
                </td>
                <td>
                  <div style="font-size:0.82rem;"><strong>D:</strong> {t.debit_account_code} - {t.debit_account_name}</div>
                  <div style="font-size:0.82rem; color:#64748b;"><strong>K:</strong> {t.credit_account_code} - {t.credit_account_name}</div>
                </td>
                <td>{t.contact_name || '-'}</td>
                <td>
                  <div>{t.description}</div>
                  {#if t.reference}
                    <div style="font-size:0.75rem; color:#64748b;">Ref: {t.reference}</div>
                  {/if}
                </td>
                <td style="text-align:right; font-weight:800;">{formatRupiah(t.amount)}</td>
                <td style="text-align:center;">
                  <button class="btn btn-danger btn-sm" on:click={() => deleteTransaction(t.id)}>Hapus</button>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
{:else if tab === 'accounts'}
  <div class="card">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
      <h3 style="margin:0;">Daftar Akun Perkiraan (Chart of Accounts)</h3>
      <button class="btn btn-primary btn-sm" on:click={() => (showAccModal = true)}>+ Tambah Akun</button>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama Akun</th>
            <th>Kategori</th>
            <th>Keterangan</th>
            <th style="text-align:right;">Saldo</th>
            <th style="text-align:center;">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {#each accounts as acc}
            <tr>
              <td><strong>{acc.code}</strong></td>
              <td style="font-weight:700;">{acc.name}</td>
              <td><span class="badge badge-info">{acc.type}</span></td>
              <td style="color:#64748b;">{acc.description || '-'}</td>
              <td style="text-align:right; font-weight:800;">{formatRupiah(acc.balance)}</td>
              <td style="text-align:center;">
                <button class="btn btn-danger btn-sm" on:click={() => deleteAccount(acc.id)}>Hapus</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{:else}
  <div class="card print-sheet">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px;">
      <div>
        <h2 style="margin:0;">Laporan Laba Rugi</h2>
        <p style="margin:4px 0 0; color:#64748b; font-size:0.86rem;">Rekapitulasi saldo akun Pendapatan dan Beban</p>
      </div>
      <button class="btn btn-outline no-print" on:click={() => window.print()}>Cetak Laporan</button>
    </div>

    <div class="grid-2">
      <div>
        <h4 style="color:#16a34a; border-bottom:2px solid #dcfce7; padding-bottom:6px;">PENDAPATAN (REVENUE)</h4>
        <table>
          <tbody>
            {#each revenueAccounts as r}
              <tr>
                <td>{r.code} - {r.name}</td>
                <td style="text-align:right; font-weight:700;">{formatRupiah(r.balance)}</td>
              </tr>
            {/each}
            <tr>
              <td style="font-weight:800;">Total Pendapatan</td>
              <td style="text-align:right; font-weight:800; color:#16a34a;">{formatRupiah(totalRevenueReport)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h4 style="color:#dc2626; border-bottom:2px solid #fee2e2; padding-bottom:6px;">BEBAN &amp; PENGELUARAN (EXPENSE)</h4>
        <table>
          <tbody>
            {#each expenseAccounts as e}
              <tr>
                <td>{e.code} - {e.name}</td>
                <td style="text-align:right; font-weight:700;">{formatRupiah(e.balance)}</td>
              </tr>
            {/each}
            <tr>
              <td style="font-weight:800;">Total Beban</td>
              <td style="text-align:right; font-weight:800; color:#dc2626;">{formatRupiah(totalExpenseReport)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div style="margin-top:20px; padding:16px; border-radius:12px; background:#f8fafc; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
      <strong style="font-size:1.05rem;">LABA / RUGI BERSIH</strong>
      <strong style="font-size:1.35rem; color:{totalRevenueReport - totalExpenseReport >= 0 ? '#16a34a' : '#dc2626'};">
        {formatRupiah(totalRevenueReport - totalExpenseReport)}
      </strong>
    </div>
  </div>
{/if}

{#if showTxModal}
  <div class="modal-backdrop">
    <div class="modal-box">
      <div class="modal-header">
        <h3 class="modal-title">Catat Transaksi Akuntansi</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showTxModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={saveTransaction}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Tipe Transaksi</label>
            <select
              class="select"
              bind:value={txForm.tx_type}
              on:change={() => applyDefaultAccounts(txForm.tx_type)}
            >
              <option value="INCOME">Pemasukan (Income)</option>
              <option value="EXPENSE">Pengeluaran (Expense)</option>
              <option value="TRANSFER">Transfer Antar Kas/Bank</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tanggal Transaksi</label>
            <input class="input" type="date" bind:value={txForm.tx_date} />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Akun Debit (Bertambah/Masuk)</label>
            <select class="select" bind:value={txForm.debit_account_id}>
              {#each accounts as acc}
                <option value={acc.id}>{acc.code} - {acc.name} ({acc.type})</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Akun Kredit (Sumber/Keluar)</label>
            <select class="select" bind:value={txForm.credit_account_id}>
              {#each accounts as acc}
                <option value={acc.id}>{acc.code} - {acc.name} ({acc.type})</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Nominal (Rp)</label>
            <input class="input" type="number" min="1" step="any" placeholder="Contoh: 1500000" bind:value={txForm.amount} />
          </div>
          <div class="form-group">
            <label class="form-label">Relasi / Pelanggan / Vendor (Opsional)</label>
            <select class="select" bind:value={txForm.contact_id}>
              <option value="">-- Tidak ada --</option>
              {#each contacts as c}
                <option value={c.id}>[{c.category_name}] {c.name}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">No. Referensi / Bukti (Opsional)</label>
          <input class="input" type="text" placeholder="Contoh: INV-202612-0001 / Bukti Transfer" bind:value={txForm.reference} />
        </div>

        <div class="form-group">
          <label class="form-label">Keterangan Transaksi</label>
          <textarea class="textarea" rows="3" placeholder="Jelaskan transaksi..." bind:value={txForm.description}></textarea>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showTxModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Transaksi</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if showAccModal}
  <div class="modal-backdrop">
    <div class="modal-box" style="max-width:520px;">
      <div class="modal-header">
        <h3 class="modal-title">Tambah Akun Perkiraan Baru</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showAccModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={saveAccount}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Kode Akun</label>
            <input class="input" type="text" placeholder="Contoh: 5104" bind:value={accForm.code} />
          </div>
          <div class="form-group">
            <label class="form-label">Tipe Akun</label>
            <select class="select" bind:value={accForm.type}>
              <option value="ASSET">ASSET (Harta/Kas)</option>
              <option value="LIABILITY">LIABILITY (Hutang)</option>
              <option value="EQUITY">EQUITY (Modal)</option>
              <option value="REVENUE">REVENUE (Pendapatan)</option>
              <option value="EXPENSE">EXPENSE (Beban)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Nama Akun</label>
          <input class="input" type="text" placeholder="Contoh: Beban Pemeliharaan" bind:value={accForm.name} />
        </div>
        <div class="form-group">
          <label class="form-label">Deskripsi</label>
          <input class="input" type="text" placeholder="Keterangan singkat akun" bind:value={accForm.description} />
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showAccModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Akun</button>
        </div>
      </form>
    </div>
  </div>
{/if}
