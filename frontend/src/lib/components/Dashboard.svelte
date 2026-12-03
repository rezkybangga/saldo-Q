<script>
  import { onMount, createEventDispatcher } from 'svelte';
  import { apiFetch } from '../api.js';
  import { formatRupiah, formatDateID } from '../utils/format.js';

  const dispatch = createEventDispatcher();

  let summary = {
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
  };
  let recentTx = [];
  let loading = true;

  onMount(loadDashboard);

  async function loadDashboard() {
    loading = true;
    try {
      const [sumData, txData] = await Promise.all([
        apiFetch('/api/accounting/summary'),
        apiFetch('/api/transactions'),
      ]);
      summary = sumData;
      recentTx = (txData || []).slice(0, 6);
    } catch {
      // handled by apiFetch
    } finally {
      loading = false;
    }
  }

  $: maxChartVal = Math.max(
    1,
    ...(summary.monthly_series || []).flatMap((m) => [m.income, m.expense])
  );
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Dashboard Bisnis</h1>
    <p class="page-subtitle">Ringkasan keuangan akuntansi, dokumen transaksi, relasi, dan e-Surat.</p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline btn-sm" on:click={loadDashboard}>Muat Ulang</button>
    <button class="btn btn-primary btn-sm" on:click={() => dispatch('navigate', 'accounting')}>
      + Catat Transaksi
    </button>
  </div>
</div>

<div class="grid-4" style="margin-bottom: 18px;">
  <div class="stat-card blue">
    <div class="stat-label">Saldo Kas &amp; Bank</div>
    <div class="stat-val">{formatRupiah(summary.cash_balance)}</div>
    <div class="stat-note">Akun Kas Utama &amp; Bank</div>
  </div>
  <div class="stat-card green">
    <div class="stat-label">Total Pemasukan</div>
    <div class="stat-val">{formatRupiah(summary.total_income)}</div>
    <div class="stat-note">Akumulasi pendapatan</div>
  </div>
  <div class="stat-card red">
    <div class="stat-label">Total Pengeluaran</div>
    <div class="stat-val">{formatRupiah(summary.total_expense)}</div>
    <div class="stat-note">Akumulasi beban &amp; belanja</div>
  </div>
  <div class="stat-card indigo">
    <div class="stat-label">Laba / Rugi Bersih</div>
    <div class="stat-val" class:negative={summary.net_profit < 0}>
      {formatRupiah(summary.net_profit)}
    </div>
    <div class="stat-note">Piutang Invoice: {formatRupiah(summary.receivables)}</div>
  </div>
</div>

<div class="grid-4" style="margin-bottom: 22px;">
  <button class="quick-tile" on:click={() => dispatch('navigate', 'contacts')}>
    <div class="qt-count">{summary.total_contacts}</div>
    <div class="qt-label">Data Relasi &amp; Maps</div>
    <div class="qt-sub">Pelanggan, Vendor, Instansi</div>
  </button>
  <button class="quick-tile" on:click={() => dispatch('navigate', 'documents')}>
    <div class="qt-count">{summary.total_docs}</div>
    <div class="qt-label">Nota, Invoice &amp; Kwitansi</div>
    <div class="qt-sub">Kelola &amp; cetak tagihan</div>
  </button>
  <button class="quick-tile" on:click={() => dispatch('navigate', 'gallery')}>
    <div class="qt-count">{summary.total_photos}</div>
    <div class="qt-label">Gallery Pengerjaan</div>
    <div class="qt-sub">Bukti foto &amp; deskripsi</div>
  </button>
  <button class="quick-tile" on:click={() => dispatch('navigate', 'esurat')}>
    <div class="qt-count">{summary.total_letters}</div>
    <div class="qt-label">Dokumen e-Surat</div>
    <div class="qt-sub">Jalan, Penawaran, Kerjasama</div>
  </button>
</div>

<div class="grid-2">
  <div class="card">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
      <h3 style="margin:0; font-size:1rem;">Grafik Arus Kas Bulanan</h3>
      <div style="display:flex; gap:12px; font-size:0.76rem; font-weight:700;">
        <span style="color:#16a34a;">&#9632; Pemasukan</span>
        <span style="color:#dc2626;">&#9632; Pengeluaran</span>
      </div>
    </div>
    {#if (summary.monthly_series || []).length === 0}
      <div class="empty-box">Belum ada transaksi bulanan untuk ditampilkan.</div>
    {:else}
      <div class="bar-chart">
        {#each summary.monthly_series as m}
          <div class="bar-col">
            <div class="bar-pair">
              <div
                class="bar income"
                style="height: {Math.max(6, (m.income / maxChartVal) * 140)}px"
                title="Pemasukan: {formatRupiah(m.income)}"
              ></div>
              <div
                class="bar expense"
                style="height: {Math.max(6, (m.expense / maxChartVal) * 140)}px"
                title="Pengeluaran: {formatRupiah(m.expense)}"
              ></div>
            </div>
            <div class="bar-label">{m.month}</div>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="card">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
      <h3 style="margin:0; font-size:1rem;">Transaksi Akuntansi Terbaru</h3>
      <button class="btn btn-outline btn-sm" on:click={() => dispatch('navigate', 'accounting')}>
        Lihat Semua
      </button>
    </div>

    {#if loading}
      <div class="empty-box">Memuat data...</div>
    {:else if recentTx.length === 0}
      <div class="empty-box">Belum ada transaksi tercatat.</div>
    {:else}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Keterangan</th>
              <th>Tipe</th>
              <th style="text-align:right">Nominal</th>
            </tr>
          </thead>
          <tbody>
            {#each recentTx as tx}
              <tr>
                <td>{formatDateID(tx.tx_date)}</td>
                <td>
                  <div style="font-weight:700;">{tx.description}</div>
                  <div style="font-size:0.75rem; color:#64748b;">{tx.tx_number}</div>
                </td>
                <td>
                  {#if tx.tx_type === 'INCOME'}
                    <span class="badge badge-success">Masuk</span>
                  {:else if tx.tx_type === 'EXPENSE'}
                    <span class="badge badge-danger">Keluar</span>
                  {:else}
                    <span class="badge badge-info">Transfer</span>
                  {/if}
                </td>
                <td style="text-align:right; font-weight:700;">{formatRupiah(tx.amount)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<style>
  .stat-card {
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 18px;
    box-shadow: var(--shadow);
    border-top: 4px solid var(--primary);
  }
  .stat-card.blue { border-top-color: #2563eb; }
  .stat-card.green { border-top-color: #16a34a; }
  .stat-card.red { border-top-color: #dc2626; }
  .stat-card.indigo { border-top-color: #6366f1; }

  .stat-label {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .stat-val {
    font-size: 1.4rem;
    font-weight: 800;
    margin: 6px 0 4px;
    color: var(--text);
  }

  .stat-val.negative {
    color: var(--danger);
  }

  .stat-note {
    font-size: 0.76rem;
    color: var(--text-muted);
  }

  .quick-tile {
    text-align: left;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
    cursor: pointer;
    transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, border-color 0.2s ease;
  }

  .quick-tile:hover {
    transform: translateY(-3px);
    border-color: #93c5fd;
    box-shadow: 0 12px 24px -8px rgba(37, 99, 235, 0.2);
  }

  .qt-count {
    font-size: 1.65rem;
    font-weight: 800;
    color: var(--primary);
  }

  .qt-label {
    font-weight: 700;
    font-size: 0.92rem;
    color: var(--text);
    margin-top: 2px;
  }

  .qt-sub {
    font-size: 0.76rem;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .bar-chart {
    display: flex;
    align-items: flex-end;
    justify-content: space-around;
    gap: 12px;
    height: 185px;
    padding-top: 16px;
    border-bottom: 1px solid var(--border);
  }

  .bar-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .bar-pair {
    display: flex;
    align-items: flex-end;
    gap: 5px;
  }

  .bar {
    width: 18px;
    border-radius: 6px 6px 0 0;
    transition: height 0.3s ease;
  }

  .bar.income { background: linear-gradient(180deg, #22c55e, #16a34a); }
  .bar.expense { background: linear-gradient(180deg, #f87171, #dc2626); }

  .bar-label {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .empty-box {
    padding: 36px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.88rem;
  }
</style>
