import { formatDateID, formatRupiah, todayISO } from './format';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name) {
  const words = String(name || 'CV')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SQ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function printTaxReportPDF({
  companySettings = {},
  taxReport,
  transactions = [],
  periodLabel = '2026-08',
  includePKP = false,
  includeLedger = true,
}) {
  if (!taxReport) return;

  const companyName = companySettings.company_name || 'CV. TELAGA ARTA BARAKA';
  const tagline = companySettings.tagline || 'Solusi Bisnis, Stone Crusher, Akuntansi & Administrasi Terpadu';
  const address = companySettings.address || '-';
  const phone = companySettings.phone || '-';
  const email = companySettings.email || '-';
  const website = companySettings.website || '';
  const npwp = companySettings.npwp || 'Belum diisi di menu Pengaturan';
  const bankInfo = [companySettings.bank_name, companySettings.bank_account, companySettings.bank_holder]
    .filter(Boolean)
    .join(' • ');
  const city = companySettings.city || 'Jakarta';
  const leaderName = companySettings.leader_name || 'Administrator';
  const leaderTitle = companySettings.leader_title || 'Direktur';
  const initials = getInitials(companyName);
  const printDate = formatDateID(todayISO());

  const totalIncome = Number(taxReport.total_income || 0);
  const totalExpense = Number(taxReport.total_expense || 0);
  const openingBalance = Number(taxReport.opening_balance || 0);
  const netProfit = Number(taxReport.net_profit || 0);
  const closingBalance = Number(taxReport.closing_balance || 0);
  const pphFinal = Math.round(Number(taxReport.pph_final_05 || 0));
  const pph21Base = Number(taxReport.pph21_base || 0);
  const pph23Base = Number(taxReport.pph23_base || 0);
  const pph23Est2 = Math.round(pph23Base * 0.02);
  const pph23Est4 = Math.round(pph23Base * 0.04);
  const dppPpn = Number(taxReport.dpp_ppn || 0);
  const ppn11 = Math.round(Number(taxReport.ppn_11 || 0));
  const pphBadan11 = Math.max(0, Math.round(netProfit * 0.11));

  const incomeRows = (taxReport.income_breakdown || [])
    .map((inc, idx) => {
      const pct = totalIncome > 0 ? ((inc.total / totalIncome) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td class="bold">${escHtml(inc.source)}</td>
          <td class="r num">${inc.count}</td>
          <td class="r num green bold">${escHtml(formatRupiah(inc.total))}</td>
          <td class="r num muted">${pct}%</td>
        </tr>`;
    })
    .join('');

  const expenseRows = (taxReport.expense_breakdown || [])
    .map((b, idx) => {
      const pct = totalExpense > 0 ? ((b.total / totalExpense) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td><div class="bold">${escHtml(b.label)}</div><div class="sub mono">${escHtml(b.category)}</div></td>
          <td class="r num">${b.count}</td>
          <td class="r num red bold">${escHtml(formatRupiah(b.total))}</td>
          <td class="r num muted">${pct}%</td>
        </tr>`;
    })
    .join('');

  const dailyList = taxReport.daily_rekap || [];
  const dailyTotalInc = dailyList.reduce((s, d) => s + Number(d.income || 0), 0);
  const dailyTotalExp = dailyList.reduce((s, d) => s + Number(d.expense || 0), 0);
  const dailyRows = dailyList
    .map(
      (d) => `
      <tr>
        <td class="num">${escHtml(formatDateID(d.date))}</td>
        <td class="r num green">${d.income > 0 ? escHtml(formatRupiah(d.income)) : '-'}</td>
        <td class="r num red">${d.expense > 0 ? escHtml(formatRupiah(d.expense)) : '-'}</td>
        <td class="r num bold">${escHtml(formatRupiah(d.closing))}</td>
      </tr>`
    )
    .join('');

  const ledgerTotalInc = transactions.filter((t) => t.tx_type === 'INCOME').reduce((s, t) => s + Number(t.amount || 0), 0);
  const ledgerTotalExp = transactions.filter((t) => t.tx_type === 'EXPENSE').reduce((s, t) => s + Number(t.amount || 0), 0);
  const ledgerLastBal =
    transactions.length > 0 ? Number(transactions[transactions.length - 1].running_balance || 0) : closingBalance;

  const ledgerRows = transactions
    .map((t) => {
      const typeTag =
        t.tx_type === 'OPENING_BALANCE'
          ? '<span class="tag tag-blue">SALDO AWAL</span> '
          : '';
      const taxTag = t.tax_category ? `<span class="tag">${escHtml(t.tax_category)}</span>` : '';
      return `
        <tr>
          <td class="c num muted">${t.row_no}</td>
          <td class="num nowrap">${escHtml(t.tx_date)}</td>
          <td>
            <div class="bold">${escHtml(t.description)}</div>
            <div class="sub">${typeTag}${taxTag}</div>
          </td>
          <td class="r num nowrap">${escHtml(t.qty_text || '-')}</td>
          <td class="r num nowrap">${escHtml(t.unit_price_text || '-')}</td>
          <td class="r num green nowrap">${t.tx_type === 'INCOME' ? escHtml(formatRupiah(t.amount)) : '-'}</td>
          <td class="r num red nowrap">${t.tx_type === 'EXPENSE' ? escHtml(formatRupiah(t.amount)) : '-'}</td>
          <td class="r num bold nowrap">${escHtml(formatRupiah(t.running_balance))}</td>
        </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Pajak Bulanan - ${escHtml(companyName)} - ${escHtml(periodLabel)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 13mm 14mm 13mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', Inter, Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 10px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    /* KOP SURAT RESMI */
    .kop {
      display: flex;
      align-items: center;
      gap: 14px;
      padding-bottom: 10px;
      border-bottom: 3px solid #0f172a;
      position: relative;
      margin-bottom: 12px;
    }
    .kop::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -6px;
      height: 1px;
      background: #0f172a;
    }
    .kop-logo {
      width: 58px;
      height: 58px;
      border-radius: 12px;
      background: linear-gradient(135deg, #047857, #0f172a);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 20px;
      letter-spacing: 1px;
      flex-shrink: 0;
      border: 1.5px solid #065f46;
    }
    .kop-body {
      flex: 1;
    }
    .kop-name {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      color: #0f172a;
      margin: 0 0 2px 0;
    }
    .kop-tagline {
      font-size: 9.5px;
      font-weight: 600;
      color: #047857;
      margin: 0 0 4px 0;
    }
    .kop-info {
      font-size: 8.8px;
      color: #334155;
      margin: 0;
      line-height: 1.35;
    }
    .kop-npwp {
      margin-top: 3px;
      font-size: 9px;
      font-weight: 700;
      color: #0f172a;
    }

    /* MINI KOP FOR LAMPIRAN */
    .mini-kop {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 5px;
      margin-bottom: 10px;
    }
    .mini-kop-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .mini-kop-sub {
      font-size: 8.5px;
      color: #475569;
    }

    /* DOC TITLE */
    .doc-title-wrap {
      text-align: center;
      margin: 14px 0 10px 0;
    }
    .doc-title {
      font-size: 13.5px;
      font-weight: 900;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      margin: 0;
      color: #0f172a;
    }
    .doc-subtitle {
      font-size: 9.5px;
      color: #475569;
      margin: 2px 0 0 0;
    }

    /* META BOX */
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      padding: 8px 10px;
      margin-bottom: 12px;
      font-size: 9px;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
    }
    .meta-table td {
      padding: 1.5px 2px;
      border: none;
      vertical-align: top;
    }
    .meta-k {
      width: 105px;
      color: #475569;
      font-weight: 600;
    }

    /* SECTION HEADERS */
    .sec-title {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #0f172a;
      border-left: 3.5px solid #047857;
      padding-left: 7px;
      margin: 12px 0 6px 0;
    }

    /* KPI CARDS */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 10px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-top: 3px solid #0f172a;
      border-radius: 6px;
      padding: 7px 8px;
      background: #ffffff;
    }
    .kpi-card.sky { border-top-color: #0284c7; }
    .kpi-card.green { border-top-color: #059669; }
    .kpi-card.red { border-top-color: #e11d48; }
    .kpi-card.amber { border-top-color: #d97706; background: #fffbeb; }
    .kpi-label {
      font-size: 7.8px;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 3px;
    }
    .kpi-val {
      font-size: 12px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      color: #0f172a;
    }
    .kpi-sub {
      font-size: 7.8px;
      color: #64748b;
      margin-top: 2px;
    }

    /* TABLES */
    table.data {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 8.8px;
    }
    table.data thead {
      display: table-header-group;
    }
    table.data tr {
      page-break-inside: avoid;
    }
    table.data th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 800;
      text-align: left;
      padding: 5px 6px;
      border: 1px solid #cbd5e1;
      font-size: 8px;
      text-transform: uppercase;
      letter-spacing: 0.25px;
    }
    table.data td {
      padding: 4px 6px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }
    table.data tbody tr:nth-child(even) {
      background: #fafafa;
    }
    table.data tr.total-row td {
      background: #e2e8f0 !important;
      font-weight: 800;
      border-top: 1.5px solid #64748b;
      border-bottom: 1.5px solid #64748b;
      color: #0f172a;
    }
    table.ledger {
      font-size: 8px;
    }
    table.ledger th {
      font-size: 7.5px;
      padding: 4px 4px;
    }
    table.ledger td {
      padding: 3px 4px;
    }

    .c { text-align: center !important; }
    .r { text-align: right !important; }
    .num { font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .bold { font-weight: 700; }
    .mono { font-family: Consolas, 'Courier New', monospace; }
    .muted { color: #64748b; }
    .green { color: #047857; }
    .red { color: #be123c; }
    .amber { color: #b45309; }
    .sub { font-size: 7.2px; color: #64748b; margin-top: 1px; }
    .tag {
      display: inline-block;
      font-size: 6.8px;
      font-weight: 700;
      padding: 0.5px 4px;
      border-radius: 3px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #334155;
    }
    .tag-blue {
      background: #e0f2fe;
      border-color: #7dd3fc;
      color: #0369a1;
    }

    .note-box {
      border: 1px solid #fde68a;
      background: #fffbeb;
      border-radius: 6px;
      padding: 7px 9px;
      font-size: 8.2px;
      color: #78350f;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .note-box strong { color: #451a03; }

    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .sign-wrap {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-top: 18px;
      page-break-inside: avoid;
    }
    .sign-box {
      width: 44%;
      text-align: center;
      font-size: 9px;
    }
    .sign-space {
      height: 54px;
    }
    .sign-name {
      font-weight: 800;
      text-decoration: underline;
    }

    .page-break {
      page-break-before: always;
    }
    .footer-note {
      margin-top: 10px;
      font-size: 7.5px;
      color: #64748b;
      border-top: 1px dashed #cbd5e1;
      padding-top: 4px;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <!-- KOP SURAT RESMI PERUSAHAAN -->
  <div class="kop">
    <div class="kop-logo">${escHtml(initials)}</div>
    <div class="kop-body">
      <h1 class="kop-name">${escHtml(companyName)}</h1>
      <div class="kop-tagline">${escHtml(tagline)}</div>
      <div class="kop-info">
        Alamat: ${escHtml(address)}<br />
        Telp: ${escHtml(phone)} &nbsp;|&nbsp; Email: ${escHtml(email)}${website ? ` &nbsp;|&nbsp; Web: ${escHtml(website)}` : ''}
      </div>
      <div class="kop-npwp">
        NPWP: ${escHtml(npwp)}${bankInfo ? ` &nbsp;&bull;&nbsp; Rekening: ${escHtml(bankInfo)}` : ''}
      </div>
    </div>
  </div>

  <!-- JUDUL DOKUMEN -->
  <div class="doc-title-wrap">
    <h2 class="doc-title">Laporan Pajak &amp; Rekapitulasi Keuangan Bulanan</h2>
    <p class="doc-subtitle">Periode Pelaporan: <strong>${escHtml(periodLabel)}</strong> &nbsp;&bull;&nbsp; Dokumen Rekapitulasi SPT Masa &amp; Buku Kas</p>
  </div>

  <!-- IDENTITAS LAPORAN -->
  <div class="meta-grid">
    <table class="meta-table">
      <tr><td class="meta-k">Nama Wajib Pajak</td><td>: <strong>${escHtml(companyName)}</strong></td></tr>
      <tr><td class="meta-k">NPWP</td><td>: <strong>${escHtml(npwp)}</strong></td></tr>
      <tr><td class="meta-k">Penanggung Jawab</td><td>: ${escHtml(leaderName)} (${escHtml(leaderTitle)})</td></tr>
    </table>
    <table class="meta-table">
      <tr><td class="meta-k">Periode Laporan</td><td>: <strong>${escHtml(periodLabel)}</strong></td></tr>
      <tr><td class="meta-k">Tanggal Cetak</td><td>: ${escHtml(printDate)}</td></tr>
      <tr><td class="meta-k">Jumlah Transaksi</td><td>: ${taxReport.tx_count || 0} baris (${taxReport.income_count || 0} masuk, ${taxReport.expense_count || 0} keluar)</td></tr>
    </table>
  </div>

  <!-- BAGIAN I: RINGKASAN KAS -->
  <div class="sec-title">I. Ringkasan Posisi Kas, Omzet &amp; Laba Rugi</div>
  <div class="kpi-grid">
    <div class="kpi-card sky">
      <div class="kpi-label">Saldo Awal Periode</div>
      <div class="kpi-val">${escHtml(formatRupiah(openingBalance))}</div>
      <div class="kpi-sub">Non-objek pajak omzet</div>
    </div>
    <div class="kpi-card green">
      <div class="kpi-label">Peredaran Bruto / Omzet</div>
      <div class="kpi-val green">${escHtml(formatRupiah(totalIncome))}</div>
      <div class="kpi-sub">${taxReport.income_count || 0} transaksi pemasukan</div>
    </div>
    <div class="kpi-card red">
      <div class="kpi-label">Total Biaya / Pengeluaran</div>
      <div class="kpi-val red">${escHtml(formatRupiah(totalExpense))}</div>
      <div class="kpi-sub">${taxReport.expense_count || 0} transaksi pengeluaran</div>
    </div>
    <div class="kpi-card amber">
      <div class="kpi-label">Laba Bersih / Saldo Akhir</div>
      <div class="kpi-val">${escHtml(formatRupiah(netProfit))}</div>
      <div class="kpi-sub">Saldo Kas Akhir: <strong>${escHtml(formatRupiah(closingBalance))}</strong></div>
    </div>
  </div>

  <!-- BAGIAN II: KEWAJIBAN PAJAK & KODE BILLING -->
  <div class="sec-title">II. Ringkasan Kewajiban Pajak &amp; Kode Billing (SPT Masa)</div>
  <table class="data">
    <thead>
      <tr>
        <th>Jenis Pajak</th>
        <th class="nowrap">Kode Billing</th>
        <th class="r">Dasar Pengenaan (DPP)</th>
        <th class="r">Tarif</th>
        <th class="r">Estimasi Pajak</th>
        <th class="nowrap">Batas Setor / Lapor</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="bold">PPh Final UMKM (PP 55/2022)</td>
        <td class="mono">411128-420</td>
        <td class="r num">${escHtml(formatRupiah(totalIncome))}</td>
        <td class="r">0,5%</td>
        <td class="r num bold amber">${escHtml(formatRupiah(pphFinal))}</td>
        <td class="nowrap">Tgl 15 bln berikutnya</td>
      </tr>
      <tr>
        <td class="bold">Objek PPh Pasal 21 (Gaji, Upah &amp; Ongkos)</td>
        <td class="mono">411121-100</td>
        <td class="r num">${escHtml(formatRupiah(pph21Base))}</td>
        <td class="r">TER / PTKP</td>
        <td class="r muted">Sesuai TER/PTKP</td>
        <td class="nowrap">Setor tgl 10 / Lapor 20</td>
      </tr>
      <tr>
        <td class="bold">Objek PPh Pasal 23 (Jasa Perbaikan &amp; Pasang)</td>
        <td class="mono">411124-104</td>
        <td class="r num">${escHtml(formatRupiah(pph23Base))}</td>
        <td class="r">2% (NPWP)</td>
        <td class="r num bold">${escHtml(formatRupiah(pph23Est2))}</td>
        <td class="nowrap">Setor tgl 10 / Lapor 20</td>
      </tr>
      ${
        includePKP
          ? `<tr>
              <td class="bold">PPN Keluaran (Khusus PKP)</td>
              <td class="mono">411211-100</td>
              <td class="r num">${escHtml(formatRupiah(dppPpn))}</td>
              <td class="r">11%</td>
              <td class="r num bold">${escHtml(formatRupiah(ppn11))}</td>
              <td class="nowrap">Akhir bln berikutnya</td>
            </tr>`
          : ''
      }
    </tbody>
  </table>

  <div class="note-box">
    <strong>Catatan Rumus Pajak:</strong>
    (1) <strong>PPh Final UMKM 0,5%</strong> = 0,5% &times; Peredaran Bruto (${escHtml(formatRupiah(totalIncome))}) = <strong>${escHtml(formatRupiah(pphFinal))}</strong>.
    (2) <strong>PPh 23 Jasa</strong> = 2% &times; Jasa ber-NPWP (${escHtml(formatRupiah(pph23Est2))}) atau 4% tanpa NPWP (${escHtml(formatRupiah(pph23Est4))}).
    (3) <strong>PPh 21</strong> mengikuti TER PP 58/2023 (upah harian &le; Rp450rb/hari = 0%; &gt; Rp450rb–Rp2,5jt = 0,5%).
    (4) <strong>Referensi PPh Badan Pasal 31E (jika non-final)</strong> = 11% &times; Laba Bersih (${escHtml(formatRupiah(netProfit))}) = ${escHtml(formatRupiah(pphBadan11))}.
  </div>

  <!-- BAGIAN III & IV: OMZET & PENGELUARAN -->
  <div class="two-col">
    <div>
      <div class="sec-title">III. Rekap Omzet per Pelanggan / Material</div>
      <table class="data">
        <thead>
          <tr>
            <th class="c" style="width:24px">No</th>
            <th>Sumber Pendapatan</th>
            <th class="r" style="width:30px">Tx</th>
            <th class="r">Total</th>
            <th class="r" style="width:38px">%</th>
          </tr>
        </thead>
        <tbody>
          ${incomeRows || '<tr><td colspan="5" class="c muted">Tidak ada pemasukan pada periode ini</td></tr>'}
          <tr class="total-row">
            <td colspan="2" class="r">TOTAL OMZET</td>
            <td class="r num">${taxReport.income_count || 0}</td>
            <td class="r num green">${escHtml(formatRupiah(totalIncome))}</td>
            <td class="r num">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div>
      <div class="sec-title">IV. Rekap Pengeluaran per Pos Pajak</div>
      <table class="data">
        <thead>
          <tr>
            <th class="c" style="width:24px">No</th>
            <th>Pos / Kategori Pajak</th>
            <th class="r" style="width:30px">Tx</th>
            <th class="r">Total</th>
            <th class="r" style="width:38px">%</th>
          </tr>
        </thead>
        <tbody>
          ${expenseRows || '<tr><td colspan="5" class="c muted">Tidak ada pengeluaran pada periode ini</td></tr>'}
          <tr class="total-row">
            <td colspan="2" class="r">TOTAL BIAYA</td>
            <td class="r num">${taxReport.expense_count || 0}</td>
            <td class="r num red">${escHtml(formatRupiah(totalExpense))}</td>
            <td class="r num">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- BAGIAN V: REKAP MUTASI HARIAN -->
  <div class="sec-title">V. Rekapitulasi Mutasi Kas Harian</div>
  <table class="data">
    <thead>
      <tr>
        <th>Tanggal</th>
        <th class="r">Pemasukan</th>
        <th class="r">Pengeluaran</th>
        <th class="r">Saldo Akhir Hari</th>
      </tr>
    </thead>
    <tbody>
      ${dailyRows || '<tr><td colspan="4" class="c muted">Tidak ada mutasi kas pada periode ini</td></tr>'}
      <tr class="total-row">
        <td>TOTAL MUTASI PERIODE ${escHtml(periodLabel)}</td>
        <td class="r num green">${escHtml(formatRupiah(dailyTotalInc))}</td>
        <td class="r num red">${escHtml(formatRupiah(dailyTotalExp))}</td>
        <td class="r num">${escHtml(formatRupiah(closingBalance))}</td>
      </tr>
    </tbody>
  </table>

  <!-- BLOK PENGESAHAN -->
  <div class="sign-wrap">
    <div class="sign-box">
      <div>Diperiksa / Diterima Oleh,</div>
      <div class="muted">Petugas Pajak / Akuntan Pemeriksa</div>
      <div class="sign-space"></div>
      <div class="sign-name">( .................................................. )</div>
      <div class="muted">NIP / Jabatan</div>
    </div>
    <div class="sign-box">
      <div>${escHtml(city)}, ${escHtml(printDate)}</div>
      <div class="muted">Penanggung Jawab Laporan Pajak</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escHtml(leaderName)}</div>
      <div class="muted">${escHtml(leaderTitle)} — ${escHtml(companyName)}</div>
    </div>
  </div>

  <div class="footer-note">
    <span>Dokumen dicetak otomatis dari sistem akuntansi ${escHtml(companyName)}</span>
    <span>Periode: ${escHtml(periodLabel)} | Tgl Cetak: ${escHtml(printDate)}</span>
  </div>

  ${
    includeLedger && transactions.length > 0
      ? `
  <!-- LAMPIRAN: RINCIAN BUKU KAS TRANSAKSI -->
  <div class="page-break">
    <div class="mini-kop">
      <div>
        <div class="mini-kop-title">${escHtml(companyName)}</div>
        <div class="mini-kop-sub">NPWP: ${escHtml(npwp)} &bull; ${escHtml(address)}</div>
      </div>
      <div class="r">
        <div class="mini-kop-title">LAMPIRAN RINCIAN BUKU KAS</div>
        <div class="mini-kop-sub">Periode: ${escHtml(periodLabel)} (${transactions.length} baris transaksi)</div>
      </div>
    </div>

    <table class="data ledger">
      <thead>
        <tr>
          <th class="c" style="width:26px">NO</th>
          <th class="nowrap" style="width:62px">TANGGAL</th>
          <th>KETERANGAN</th>
          <th class="r nowrap" style="width:42px">QTY</th>
          <th class="r nowrap" style="width:62px">SATUAN</th>
          <th class="r nowrap" style="width:76px">PEMASUKAN</th>
          <th class="r nowrap" style="width:76px">PENGELUARAN</th>
          <th class="r nowrap" style="width:82px">JUMLAH</th>
        </tr>
      </thead>
      <tbody>
        ${ledgerRows}
        <tr class="total-row">
          <td colspan="5" class="r">TOTAL RINCIAN BUKU KAS (${transactions.length} BARIS)</td>
          <td class="r num green nowrap">${escHtml(formatRupiah(ledgerTotalInc))}</td>
          <td class="r num red nowrap">${escHtml(formatRupiah(ledgerTotalExp))}</td>
          <td class="r num nowrap">${escHtml(formatRupiah(ledgerLastBal))}</td>
        </tr>
      </tbody>
    </table>

    <div class="footer-note">
      <span>Lampiran Buku Kas — ${escHtml(companyName)}</span>
      <span>Total Pemasukan: ${escHtml(formatRupiah(ledgerTotalInc))} | Total Pengeluaran: ${escHtml(formatRupiah(ledgerTotalExp))} | Saldo Akhir: ${escHtml(formatRupiah(ledgerLastBal))}</span>
    </div>
  </div>`
      : ''
  }
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}
