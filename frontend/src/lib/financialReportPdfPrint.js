import { formatDateID, formatRupiah, todayISO } from './format';
import { COMPANY_LOGO_DATA_URI } from './companyLogoData';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function printFinancialReportPDF({
  reportType = 'all', // 'laba_rugi' | 'neraca' | 'aktiva_tetap' | 'all'
  companySettings = {},
  periodLabel = '',
  cutoffDate = '',
  incomeStatement = {},
  balanceSheet = {},
  fixedAssets = { rows: [], totals: {} },
}) {
  const companyName = companySettings.company_name || 'CV. TELAGA ARTA BARAKA';
  const address = companySettings.address || '-';
  const phone = companySettings.phone || '';
  const email = companySettings.email || '';
  const npwp = companySettings.npwp || '';
  const city = companySettings.city || '';
  const leaderName = companySettings.leader_name || 'Direktur';
  const leaderTitle = companySettings.leader_title || 'Direktur';

  const titleMap = {
    laba_rugi: 'LAPORAN LABA RUGI (INCOME STATEMENT)',
    neraca: 'LAPORAN POSISI KEUANGAN (NERACA)',
    aktiva_tetap: 'DAFTAR AKTIVA TETAP & PENYUSUTAN',
    all: 'LAPORAN KEUANGAN LENGKAP (LABA RUGI, NERACA & AKTIVA TETAP)',
  };
  const docTitle = titleMap[reportType] || titleMap.all;
  const showLR = reportType === 'laba_rugi' || reportType === 'all';
  const showNeraca = reportType === 'neraca' || reportType === 'all';
  const showAktiva = reportType === 'aktiva_tetap' || reportType === 'all';

  const lrSection = showLR
    ? `
    <div class="section">
      <div class="sec-head">
        <h2>I. LAPORAN LABA RUGI</h2>
        <span>Periode: ${escHtml(periodLabel)}</span>
      </div>
      <table class="fin-table">
        <thead>
          <tr>
            <th style="width:72px">Kode</th>
            <th>Keterangan Pos Pendapatan &amp; Beban</th>
            <th class="r" style="width:155px">Jumlah (Rp)</th>
          </tr>
        </thead>
        <tbody>
          <tr class="group-row"><td colspan="3">PENDAPATAN USAHA</td></tr>
          ${
            (incomeStatement.revenueRows || []).length > 0
              ? incomeStatement.revenueRows
                  .map(
                    (r) => `
                  <tr>
                    <td class="mono muted">${escHtml(r.code || '-')}</td>
                    <td>${escHtml(r.name)}</td>
                    <td class="r num">${escHtml(formatRupiah(r.amount))}</td>
                  </tr>`
                  )
                  .join('')
              : `<tr><td class="mono muted">4101</td><td>Pendapatan Usaha Periode Berjalan</td><td class="r num">${escHtml(formatRupiah(incomeStatement.totalRevenue || 0))}</td></tr>`
          }
          <tr class="subtotal-row">
            <td colspan="2">Total Pendapatan Usaha</td>
            <td class="r num pos">${escHtml(formatRupiah(incomeStatement.totalRevenue || 0))}</td>
          </tr>

          <tr class="group-row"><td colspan="3">BEBAN USAHA &amp; OPERASIONAL</td></tr>
          ${
            (incomeStatement.expenseRows || []).length > 0
              ? incomeStatement.expenseRows
                  .map(
                    (r) => `
                  <tr>
                    <td class="mono muted">${escHtml(r.code || '-')}</td>
                    <td>${escHtml(r.name)}</td>
                    <td class="r num">${escHtml(formatRupiah(r.amount))}</td>
                  </tr>`
                  )
                  .join('')
              : `<tr><td class="mono muted">5101</td><td>Beban Operasional Periode Berjalan</td><td class="r num">${escHtml(formatRupiah(incomeStatement.totalOperatingExpense || 0))}</td></tr>`
          }
          ${
            incomeStatement.includeDepreciation && (incomeStatement.periodDepreciation || 0) > 0
              ? `<tr>
                  <td class="mono muted">5201</td>
                  <td>Beban Penyusutan Aktiva Tetap (Garis Lurus)</td>
                  <td class="r num">${escHtml(formatRupiah(incomeStatement.periodDepreciation))}</td>
                </tr>`
              : ''
          }
          <tr class="subtotal-row">
            <td colspan="2">Total Beban Usaha</td>
            <td class="r num neg">(${escHtml(formatRupiah(incomeStatement.totalExpense || 0))})</td>
          </tr>

          <tr class="highlight-row">
            <td colspan="2">LABA (RUGI) SEBELUM PAJAK</td>
            <td class="r num">${escHtml(formatRupiah(incomeStatement.ebt || 0))}</td>
          </tr>
          <tr>
            <td class="mono muted">5301</td>
            <td>Estimasi PPh Final UMKM (0,5% &times; Omzet)</td>
            <td class="r num neg">(${escHtml(formatRupiah(incomeStatement.pphFinal || 0))})</td>
          </tr>
          <tr class="grand-row">
            <td colspan="2">LABA (RUGI) BERSIH SETELAH PAJAK</td>
            <td class="r num">${escHtml(formatRupiah(incomeStatement.netIncome || 0))}</td>
          </tr>
        </tbody>
      </table>
    </div>`
    : '';

  const neracaSection = showNeraca
    ? `
    <div class="section ${showLR ? 'page-break-auto' : ''}">
      <div class="sec-head">
        <h2>${showLR ? 'II.' : ''} NERACA (LAPORAN POSISI KEUANGAN)</h2>
        <span>Per Tanggal: ${escHtml(cutoffDate ? formatDateID(cutoffDate) : periodLabel)}</span>
      </div>
      <div class="neraca-grid">
        <div>
          <table class="fin-table">
            <thead>
              <tr>
                <th>AKTIVA (ASET)</th>
                <th class="r" style="width:128px">Nilai (Rp)</th>
              </tr>
            </thead>
            <tbody>
              <tr class="group-row"><td colspan="2">Aktiva Lancar</td></tr>
              <tr>
                <td>Kas &amp; Bank (Saldo Akhir)</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.cashAndBank || 0))}</td>
              </tr>
              <tr>
                <td>Piutang Usaha (Invoice Belum Lunas)</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.receivables || 0))}</td>
              </tr>
              <tr>
                <td>Persediaan Barang / Material</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.inventory || 0))}</td>
              </tr>
              <tr class="subtotal-row">
                <td>Total Aktiva Lancar</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.totalCurrentAssets || 0))}</td>
              </tr>

              <tr class="group-row"><td colspan="2">Aktiva Tetap</td></tr>
              <tr>
                <td>Nilai Perolehan Aktiva Tetap</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.fixedAssetsCost || 0))}</td>
              </tr>
              <tr>
                <td>Akumulasi Penyusutan Aktiva Tetap</td>
                <td class="r num neg">(${escHtml(formatRupiah(balanceSheet.accumDepreciation || 0))})</td>
              </tr>
              <tr class="subtotal-row">
                <td>Nilai Buku Aktiva Tetap</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.netFixedAssets || 0))}</td>
              </tr>

              <tr class="grand-row">
                <td>TOTAL AKTIVA</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.totalAssets || 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <table class="fin-table">
            <thead>
              <tr>
                <th>PASIVA (KEWAJIBAN &amp; EKUITAS)</th>
                <th class="r" style="width:128px">Nilai (Rp)</th>
              </tr>
            </thead>
            <tbody>
              <tr class="group-row"><td colspan="2">Kewajiban Jangka Pendek</td></tr>
              <tr>
                <td>Utang Usaha</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.payables || 0))}</td>
              </tr>
              <tr>
                <td>Utang Pajak Periode Berjalan (Est.)</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.taxPayable || 0))}</td>
              </tr>
              <tr class="subtotal-row">
                <td>Total Kewajiban</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.totalLiabilities || 0))}</td>
              </tr>

              <tr class="group-row"><td colspan="2">Ekuitas / Modal</td></tr>
              <tr>
                <td>Modal Disetor / Saldo Awal Kas</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.openingEquity || 0))}</td>
              </tr>
              <tr>
                <td>Modal Aktiva Tetap &amp; Penyesuaian</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.assetEquity || 0))}</td>
              </tr>
              <tr>
                <td>Laba (Rugi) Periode Berjalan</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.currentEarnings || 0))}</td>
              </tr>
              <tr class="subtotal-row">
                <td>Total Ekuitas</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.totalEquity || 0))}</td>
              </tr>

              <tr class="grand-row">
                <td>TOTAL PASIVA</td>
                <td class="r num">${escHtml(formatRupiah(balanceSheet.totalPassiva || 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`
    : '';

  const aktivaSection = showAktiva
    ? `
    <div class="section ${showLR || showNeraca ? 'page-break' : ''}">
      <div class="sec-head">
        <h2>${showLR || showNeraca ? 'III.' : ''} DAFTAR AKTIVA TETAP &amp; PENYUSUTAN</h2>
        <span>Metode Garis Lurus (Fiskal PMK 72/2023) &middot; Per ${escHtml(cutoffDate ? formatDateID(cutoffDate) : periodLabel)}</span>
      </div>
      <table class="fin-table asset-table">
        <thead>
          <tr>
            <th class="c" style="width:24px">No</th>
            <th>Nama Aktiva &amp; Kode</th>
            <th>Kategori</th>
            <th class="c" style="width:66px">Tgl Perolehan</th>
            <th class="c" style="width:30px">Qty</th>
            <th class="r" style="width:90px">Harga Perolehan</th>
            <th class="c" style="width:40px">Umur</th>
            <th class="r" style="width:82px">Susut / Bln</th>
            <th class="r" style="width:88px">Akum. Susut</th>
            <th class="r" style="width:92px">Nilai Buku</th>
          </tr>
        </thead>
        <tbody>
          ${
            (fixedAssets.rows || []).length > 0
              ? fixedAssets.rows
                  .map(
                    (a, idx) => `
                  <tr>
                    <td class="c muted num">${idx + 1}</td>
                    <td>
                      <div class="bold">${escHtml(a.name)}</div>
                      <div class="sub mono">${escHtml(a.asset_code || '-')}${a.plate_number ? ` &middot; ${escHtml(a.plate_number)}` : ''}</div>
                    </td>
                    <td>${escHtml(a.category || '-')}</td>
                    <td class="c nowrap muted num">${escHtml(a.purchase_date || '-')}</td>
                    <td class="c num">${escHtml(a.quantity || 1)}</td>
                    <td class="r num nowrap">${escHtml(formatRupiah(a.acquisitionCost))}</td>
                    <td class="c num">${a.usefulLife > 0 ? `${a.usefulLife} Th` : '-'}</td>
                    <td class="r num nowrap">${escHtml(formatRupiah(a.monthlyDepr))}</td>
                    <td class="r num nowrap neg">${escHtml(formatRupiah(a.accumDepr))}</td>
                    <td class="r num nowrap bold">${escHtml(formatRupiah(a.bookValue))}</td>
                  </tr>`
                  )
                  .join('')
              : `<tr><td colspan="10" class="c muted">Belum ada data aktiva tetap tercatat di menu Aset Perusahaan.</td></tr>`
          }
          <tr class="grand-row">
            <td colspan="5" class="r">TOTAL AKTIVA TETAP (${(fixedAssets.rows || []).length} Item)</td>
            <td class="r num nowrap">${escHtml(formatRupiah(fixedAssets.totals?.totalCost || 0))}</td>
            <td class="c">-</td>
            <td class="r num nowrap">${escHtml(formatRupiah(fixedAssets.totals?.totalMonthlyDepr || 0))}</td>
            <td class="r num nowrap">${escHtml(formatRupiah(fixedAssets.totals?.totalAccumDepr || 0))}</td>
            <td class="r num nowrap">${escHtml(formatRupiah(fixedAssets.totals?.totalBookValue || 0))}</td>
          </tr>
        </tbody>
      </table>
    </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(docTitle)} - ${escHtml(companyName)}</title>
  <style>
    @page {
      size: A4 ${reportType === 'aktiva_tetap' ? 'landscape' : 'portrait'};
      margin: 14mm 14mm 16mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
      color: #334155;
      background: #ffffff;
      font-size: 9.5px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .kop {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      padding-bottom: 12px;
      border-bottom: 2px solid #1b365d;
      margin-bottom: 16px;
    }
    .kop-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .kop-logo {
      height: 62px;
      width: auto;
      max-width: 145px;
      object-fit: contain;
    }
    .kop-co {
      font-size: 14.5px;
      font-weight: 800;
      color: #1b365d;
      text-transform: uppercase;
      margin: 0 0 2px 0;
    }
    .kop-info {
      font-size: 8.5px;
      color: #475569;
      white-space: pre-line;
    }
    .kop-right {
      text-align: right;
    }
    .kop-title {
      font-size: 11px;
      font-weight: 800;
      color: #0f766e;
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }
    .kop-period {
      font-size: 9px;
      color: #475569;
      margin-top: 3px;
    }

    .section { margin-bottom: 18px; }
    .page-break { page-break-before: always; }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 1.5px solid #1b365d;
      padding-bottom: 5px;
      margin-bottom: 9px;
    }
    .sec-head h2 {
      margin: 0;
      font-size: 11px;
      font-weight: 800;
      color: #1b365d;
      letter-spacing: 0.4px;
    }
    .sec-head span {
      font-size: 8.5px;
      color: #0f766e;
      font-weight: 600;
    }

    .neraca-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      align-items: start;
    }

    table.fin-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
    }
    table.asset-table { font-size: 8.2px; }
    table.fin-table thead { display: table-header-group; }
    table.fin-table tr { page-break-inside: avoid; }
    table.fin-table th {
      background: #f1f5f9;
      color: #1b365d;
      font-weight: 700;
      font-size: 8px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 6px 6px;
      border-top: 1.5px solid #1b365d;
      border-bottom: 1px solid #1b365d;
      text-align: left;
    }
    table.fin-table td {
      padding: 5.5px 6px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .group-row td {
      background: #f8fafc;
      font-weight: 700;
      color: #0f766e;
      font-size: 8.2px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding-top: 7px;
      padding-bottom: 5px;
    }
    .subtotal-row td {
      font-weight: 700;
      color: #1e293b;
      background: #f8fafc;
      border-top: 1px solid #cbd5e1;
    }
    .highlight-row td {
      font-weight: 700;
      color: #1b365d;
      background: #f1f5f9;
    }
    .grand-row td {
      font-weight: 800;
      color: #1b365d;
      background: #eef4fb;
      border-top: 1.5px solid #1b365d;
      border-bottom: 1.5px solid #1b365d;
      padding: 7px 6px;
      font-size: 9.5px;
    }

    .sign-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 26px;
      page-break-inside: avoid;
    }
    .sign-box {
      width: 210px;
      text-align: center;
      font-size: 9px;
    }
    .sign-space { height: 56px; }
    .sign-name {
      font-weight: 700;
      text-transform: uppercase;
      color: #1b365d;
      border-top: 1px solid #1b365d;
      padding-top: 4px;
      display: inline-block;
      min-width: 165px;
    }
    .sign-role { font-size: 8.2px; color: #0f766e; margin-top: 2px; }

    .c { text-align: center !important; }
    .r { text-align: right !important; }
    .num { font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .bold { font-weight: 700; color: #1e293b; }
    .mono { font-family: Consolas, 'Courier New', monospace; }
    .muted { color: #64748b; }
    .sub { font-size: 7.5px; color: #64748b; margin-top: 1px; }
    .pos { color: #0f766e !important; }
    .neg { color: #be123c !important; }
  </style>
</head>
<body>
  <div class="kop">
    <div class="kop-left">
      <img src="${COMPANY_LOGO_DATA_URI}" alt="${escHtml(companyName)}" class="kop-logo" />
      <div>
        <h1 class="kop-co">${escHtml(companyName)}</h1>
        <div class="kop-info">${escHtml(address)}${phone ? `\nTelp. ${escHtml(phone)}` : ''}${email ? ` · ${escHtml(email)}` : ''}${npwp ? `\nNPWP: ${escHtml(npwp)}` : ''}</div>
      </div>
    </div>
    <div class="kop-right">
      <div class="kop-title">${escHtml(docTitle)}</div>
      <div class="kop-period">Periode: <strong>${escHtml(periodLabel)}</strong></div>
      <div class="kop-period">Dicetak: ${escHtml(formatDateID(todayISO()))}</div>
    </div>
  </div>

  ${lrSection}
  ${neracaSection}
  ${aktivaSection}

  <div class="sign-wrap">
    <div class="sign-box">
      <div class="muted">${city ? `${escHtml(city)}, ` : ''}${escHtml(formatDateID(todayISO()))}</div>
      <div style="font-weight:600;color:#1b365d;margin-top:2px">Mengetahui,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escHtml(leaderName)}</div>
      <div class="sign-role">${escHtml(leaderTitle)}</div>
    </div>
  </div>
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

  const fdoc = iframe.contentWindow?.document;
  if (!fdoc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  fdoc.open();
  fdoc.write(html);
  fdoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
