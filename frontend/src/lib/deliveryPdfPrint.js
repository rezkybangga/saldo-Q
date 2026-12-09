import { formatDateID, formatNumberID, formatRupiah, todayISO } from './format';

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

function fmtQty(n) {
  const num = Number(n || 0);
  return num > 0 ? formatNumberID(num) : '';
}

function fmtRpOrBlank(n) {
  const num = Number(n || 0);
  return num > 0 ? formatRupiah(num) : '';
}

function fmtRpOrDash(n) {
  const num = Number(n || 0);
  return num > 0 ? formatRupiah(num) : '—';
}

export function printDeliveryReportPDF({
  companySettings = {},
  items = [],
  summary = {},
  periodLabel = 'Semua Periode',
}) {
  const companyName = companySettings.company_name || 'CV. TELAGA ARTA BARAKA';
  const tagline = companySettings.tagline || 'Solusi Bisnis, Stone Crusher, Akuntansi & Armada';
  const address = companySettings.address || '-';
  const phone = companySettings.phone || '-';
  const email = companySettings.email || '-';
  const npwp = companySettings.npwp || '-';
  const city = companySettings.city || 'Jakarta';
  const leaderName = companySettings.leader_name || 'Administrator';
  const leaderTitle = companySettings.leader_title || 'Direktur';
  const initials = getInitials(companyName);
  const printDate = formatDateID(todayISO());

  const rowsHtml = items
    .map(
      (r) => `
      <tr>
        <td class="c num">${r.row_no}</td>
        <td class="c num nowrap">${escHtml(r.delivery_date)}</td>
        <td class="bold">${escHtml(r.description)}</td>
        <td class="c mono nowrap">${escHtml(r.plate_number || '-')}</td>
        <td class="c nowrap">${escHtml(r.unit || 'TON')}</td>

        <td class="r num">${escHtml(fmtQty(r.abu_batu_qty))}</td>
        <td class="r num nowrap">${escHtml(fmtRpOrBlank(r.abu_batu_price))}</td>
        <td class="r num bold nowrap">${escHtml(fmtRpOrDash(r.abu_batu_total))}</td>

        <td class="r num">${escHtml(fmtQty(r.medium_qty))}</td>
        <td class="r num nowrap">${escHtml(fmtRpOrBlank(r.medium_price))}</td>
        <td class="r num bold nowrap">${escHtml(fmtRpOrDash(r.medium_total))}</td>

        <td class="r num">${escHtml(fmtQty(r.split12_qty))}</td>
        <td class="r num nowrap">${escHtml(fmtRpOrBlank(r.split12_price))}</td>
        <td class="r num bold nowrap">${escHtml(fmtRpOrDash(r.split12_total))}</td>

        <td class="r num">${escHtml(fmtQty(r.split11_qty))}</td>
        <td class="r num nowrap">${escHtml(fmtRpOrBlank(r.split11_price))}</td>
        <td class="r num bold nowrap">${escHtml(fmtRpOrDash(r.split11_total))}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Data Pengiriman Material - ${escHtml(companyName)} - ${escHtml(periodLabel)}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm 10mm 12mm 10mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', Inter, Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 8.5px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .kop {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 8px;
      border-bottom: 3px solid #0f172a;
      position: relative;
      margin-bottom: 10px;
    }
    .kop::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5px;
      height: 1px;
      background: #0f172a;
    }
    .kop-logo {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      background: linear-gradient(135deg, #047857, #0f172a);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 16px;
      flex-shrink: 0;
    }
    .kop-body { flex: 1; }
    .kop-name { font-size: 15px; font-weight: 900; text-transform: uppercase; margin: 0; }
    .kop-tagline { font-size: 8.5px; font-weight: 600; color: #047857; margin: 1px 0 2px 0; }
    .kop-info { font-size: 8px; color: #334155; }
    .kop-right { text-align: right; }
    .kop-doc-title { font-size: 11px; font-weight: 900; text-transform: uppercase; }
    .kop-doc-period { font-size: 9px; font-weight: 700; color: #047857; }

    table.grid {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.6px;
    }
    table.grid thead { display: table-header-group; }
    table.grid tr { page-break-inside: avoid; }
    table.grid th, table.grid td {
      border: 1px solid #cbd5e1;
      padding: 4px 5px;
      vertical-align: middle;
    }
    .th-dark { background: #0f172a; color: #f8fafc; font-weight: 800; text-align: center; text-transform: uppercase; letter-spacing: 0.3px; }
    .th-abu { background: #1e293b; color: #fcd34d; font-weight: 800; text-align: center; border-top: 2.5px solid #f59e0b; }
    .th-med { background: #1e293b; color: #fda4af; font-weight: 800; text-align: center; border-top: 2.5px solid #f43f5e; }
    .th-s12 { background: #1e293b; color: #6ee7b7; font-weight: 800; text-align: center; border-top: 2.5px solid #10b981; }
    .th-s11 { background: #1e293b; color: #7dd3fc; font-weight: 800; text-align: center; border-top: 2.5px solid #0ea5e9; }
    .th-sub { background: #f1f5f9; color: #334155; font-weight: 700; text-align: center; font-size: 7px; text-transform: uppercase; }
    table.grid tbody tr:nth-child(even) { background: #f8fafc; }
    .total-row td {
      background: #e2e8f0 !important;
      font-weight: 800;
      border-top: 1.8px solid #0f172a;
      border-bottom: 1.8px solid #0f172a;
    }
    .c { text-align: center; }
    .r { text-align: right; }
    .num { font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .bold { font-weight: 700; }
    .mono { font-family: Consolas, 'Courier New', monospace; }

    .summary-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 8px;
      padding: 6px 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 5px;
      font-size: 8.5px;
      page-break-inside: avoid;
    }
    .sign-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 14px;
      page-break-inside: avoid;
    }
    .sign-box { width: 220px; text-align: center; font-size: 8.5px; }
    .sign-space { height: 46px; }
    .sign-name { font-weight: 800; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="kop">
    <div class="kop-logo">${escHtml(initials)}</div>
    <div class="kop-body">
      <div class="kop-name">${escHtml(companyName)}</div>
      <div class="kop-tagline">${escHtml(tagline)}</div>
      <div class="kop-info">${escHtml(address)} &bull; Telp: ${escHtml(phone)} &bull; Email: ${escHtml(email)} &bull; NPWP: ${escHtml(npwp)}</div>
    </div>
    <div class="kop-right">
      <div class="kop-doc-title">Catatan Data Pengiriman Material</div>
      <div class="kop-doc-period">Periode: ${escHtml(periodLabel)}</div>
      <div class="kop-info">Tgl Cetak: ${escHtml(printDate)} &bull; ${items.length} Ritase</div>
    </div>
  </div>

  <table class="grid">
    <thead>
      <tr>
        <th rowspan="2" class="th-dark" style="width:24px">No</th>
        <th rowspan="2" class="th-dark" style="width:58px">Tanggal</th>
        <th rowspan="2" class="th-dark">Keterangan</th>
        <th rowspan="2" class="th-dark" style="width:64px">Plat</th>
        <th rowspan="2" class="th-dark" style="width:38px">Unit</th>
        <th colspan="3" class="th-abu">Abu Batu</th>
        <th colspan="3" class="th-med">Medium</th>
        <th colspan="3" class="th-s12">Material (1-2)</th>
        <th colspan="3" class="th-s11">Material (1-1)</th>
      </tr>
      <tr>
        <th class="th-sub">QTT</th>
        <th class="th-sub">Satuan</th>
        <th class="th-sub">Jumlah</th>
        <th class="th-sub">QTT</th>
        <th class="th-sub">Satuan</th>
        <th class="th-sub">Jumlah</th>
        <th class="th-sub">QTT</th>
        <th class="th-sub">Satuan</th>
        <th class="th-sub">Jumlah</th>
        <th class="th-sub">QTT</th>
        <th class="th-sub">Satuan</th>
        <th class="th-sub">Jumlah</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="17" class="c">Belum ada catatan pengiriman pada periode ini.</td></tr>'}
      <tr class="total-row">
        <td colspan="5" class="r">TOTAL (${items.length} RITASE)</td>
        <td class="r num">${escHtml(formatNumberID(summary.abu_batu_qty || 0))}</td>
        <td></td>
        <td class="r num nowrap">${escHtml(formatRupiah(summary.abu_batu_total || 0))}</td>
        <td class="r num">${escHtml(formatNumberID(summary.medium_qty || 0))}</td>
        <td></td>
        <td class="r num nowrap">${escHtml(formatRupiah(summary.medium_total || 0))}</td>
        <td class="r num">${escHtml(formatNumberID(summary.split12_qty || 0))}</td>
        <td></td>
        <td class="r num nowrap">${escHtml(formatRupiah(summary.split12_total || 0))}</td>
        <td class="r num">${escHtml(formatNumberID(summary.split11_qty || 0))}</td>
        <td></td>
        <td class="r num nowrap">${escHtml(formatRupiah(summary.split11_total || 0))}</td>
      </tr>
    </tbody>
  </table>

  <div class="summary-strip">
    <div><strong>Total Ritase:</strong> ${summary.total_trips || items.length} pengiriman</div>
    <div><strong>Total Volume / Tonase:</strong> ${escHtml(formatNumberID(summary.total_qty || 0))}</div>
    <div><strong>GRAND TOTAL NILAI PENGIRIMAN:</strong> ${escHtml(formatRupiah(summary.grand_total || 0))}</div>
  </div>

  <div class="sign-wrap">
    <div class="sign-box">
      <div>${escHtml(city)}, ${escHtml(printDate)}</div>
      <div>Mengetahui,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escHtml(leaderName)}</div>
      <div>${escHtml(leaderTitle)}</div>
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
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
