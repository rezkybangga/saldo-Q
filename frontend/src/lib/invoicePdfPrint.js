import { formatDateID, formatNumberID, formatRupiah, terbilang } from './format';

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtShortDate(iso) {
  if (!iso) return '-';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const yr = m[1].slice(-2);
  const mo = months[Number(m[2]) - 1] || m[2];
  return `${m[3]}-${mo}-${yr}`;
}

function fmtNumRp(n) {
  const num = Math.round(Number(n || 0));
  return new Intl.NumberFormat('id-ID').format(num);
}

function getShieldSVG(companyName) {
  const words = String(companyName || 'TB')
    .replace(/^(CV\.?|PT\.?)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let letters = 'TB';
  if (words.length >= 2) {
    letters = (words[0][0] + words[words.length - 1][0]).toUpperCase();
  } else if (words.length === 1) {
    letters = words[0].slice(0, 2).toUpperCase();
  }
  return `
    <svg width="52" height="58" viewBox="0 0 56 62" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 6H52V32C52 46.5 40.5 55.8 28 59.5C15.5 55.8 4 46.5 4 32V6Z" fill="#EFF6FF" stroke="#1E3A8A" stroke-width="3.2"/>
      <path d="M8.5 10.5H47.5V31.5C47.5 43.5 38 51.4 28 54.6C18 51.4 8.5 43.5 8.5 31.5V10.5Z" fill="#FFFFFF" stroke="#D97706" stroke-width="1.2"/>
      <text x="28" y="38" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="900" fill="#1E3A8A" letter-spacing="-0.5">${escHtml(letters)}</text>
    </svg>`;
}

function cleanPersonName(name) {
  return String(name || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim();
}

export function printInvoicePDF(doc, companySettings = {}, directorName = '') {
  if (!doc) return;

  const companyName = companySettings.company_name || '-';
  const address = companySettings.address || '-';
  const phone = companySettings.phone || '';
  const email = companySettings.email || '';
  const city = companySettings.city || '';
  const bankName = companySettings.bank_name || '-';
  const bankAccount = companySettings.bank_account || '-';
  const bankHolder = companySettings.bank_holder || companyName;
  const sellerDisplayName =
    cleanPersonName(directorName) ||
    cleanPersonName(doc.seller_name) ||
    cleanPersonName(companySettings.leader_name) ||
    cleanPersonName(doc.signed_by) ||
    '-';

  const items = doc.items || [];
  const weighing = doc.weighing_records || [];
  const isKwitansi = doc.doc_type === 'KWITANSI';

  const subtotal = Number(doc.subtotal || 0);
  const dp1 = Number(doc.dp1 || 0);
  const dp2 = Number(doc.dp2 || 0);
  const discount = Number(doc.discount || 0);
  const taxPercent = Number(doc.tax_percent || 0);
  const taxAmount = Number(doc.tax_amount || 0);
  const grandTotal = Number(doc.total || 0);

  const greetingText =
    (doc.notes && doc.notes.trim()) || 'TERIMA KASIH semoga tetap menjadi pelanggan kami.';

  const itemRowsHtml = items
    .map(
      (it) => `
      <tr>
        <td class="c nowrap muted">${escHtml(it.item_date || fmtShortDate(doc.doc_date))}</td>
        <td>
          <div class="bold">${escHtml(it.item_name)}</div>
          ${it.description ? `<div class="sub">${escHtml(it.description)}</div>` : ''}
        </td>
        <td class="r num bold">${escHtml(formatNumberID(it.qty || 0))}</td>
        <td class="c">${escHtml(it.unit || 'Ton')}</td>
        <td class="r num nowrap">Rp ${escHtml(fmtNumRp(it.unit_price || 0))}</td>
        <td class="r num bold nowrap">Rp ${escHtml(fmtNumRp(it.total_price || Number(it.qty || 0) * Number(it.unit_price || 0)))}</td>
      </tr>`
    )
    .join('');

  // Weighbridge totals
  const weighTotalNetto = weighing.reduce((s, r) => s + Number(r.netto || 0), 0);
  const weighTotalSub = weighing.reduce(
    (s, r) => s + Number(r.sub_total || Math.round(Number(r.netto || 0) * Number(r.price || 0))),
    0
  );
  const weighDefaultUnit = weighing[0]?.unit || 'Ton';
  const weighFirstPrice = weighing[0]?.price || 0;
  const allSamePrice = weighing.length > 0 && weighing.every((r) => Number(r.price || 0) === Number(weighFirstPrice));

  const weighRowsHtml = weighing
    .map((r, idx) => {
      const sub = Number(r.sub_total || Math.round(Number(r.netto || 0) * Number(r.price || 0)));
      return `
        <tr>
          <td class="c num muted">${idx + 1}</td>
          <td class="c num nowrap">${escHtml(fmtShortDate(r.tanggal))}</td>
          <td class="bold">${escHtml(r.jenis_barang || '-')}</td>
          <td class="c mono nowrap">${escHtml(r.no_record || '-')}</td>
          <td class="c mono bold nowrap">${escHtml(r.no_pol || '-')}</td>
          <td class="r num bold">${escHtml(formatNumberID(r.netto || 0))}</td>
          <td class="c">${escHtml(r.unit || 'Ton')}</td>
          <td class="r num nowrap">Rp ${escHtml(fmtNumRp(r.price || 0))}</td>
          <td class="r num bold nowrap">Rp ${escHtml(fmtNumRp(sub))}</td>
        </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(doc.doc_type)} ${escHtml(doc.doc_number)} - ${escHtml(doc.recipient_name)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 13mm 14mm 15mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', Inter, Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 10px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* TOP HEADER */
    .inv-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 14px;
      border-bottom: 2.5px solid #1e3a8a;
      position: relative;
      margin-bottom: 14px;
    }
    .inv-header::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5.5px;
      height: 1.5px;
      background: #d97706;
    }
    .brand-col {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      max-width: 56%;
    }
    .brand-name {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.4px;
      color: #0f172a;
      text-transform: uppercase;
      margin: 0 0 3px 0;
    }
    .brand-office-label {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1e3a8a;
      margin-bottom: 2px;
    }
    .brand-info {
      font-size: 9px;
      color: #334155;
      line-height: 1.4;
      white-space: pre-line;
    }

    .right-col {
      text-align: right;
      min-width: 40%;
    }
    .doc-badge {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 2px;
      color: #1e3a8a;
      line-height: 1;
      margin: 0 0 8px 0;
    }
    .meta-pill-box {
      display: inline-block;
      text-align: left;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-left: 3.5px solid #1e3a8a;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 9.2px;
    }
    .meta-pill-box table { border-collapse: collapse; }
    .meta-pill-box td { padding: 1.5px 4px; }
    .meta-k { color: #64748b; font-weight: 600; }
    .meta-v { color: #0f172a; font-weight: 800; font-family: Consolas, 'Courier New', monospace; }

    /* RECIPIENT ROW */
    .recipient-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 14px;
    }
    .to-box {
      flex: 1;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #f8fafc;
      padding: 9px 12px;
    }
    .to-label {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748b;
      margin-bottom: 3px;
    }
    .to-name {
      font-size: 12.5px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
    }
    .to-addr {
      font-size: 9.2px;
      color: #334155;
      margin-top: 2px;
      white-space: pre-line;
    }

    /* TABLES */
    table.inv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 9.5px;
    }
    table.inv-table thead { display: table-header-group; }
    table.inv-table tr { page-break-inside: avoid; }
    table.inv-table th {
      background: #1e3a5f;
      color: #ffffff;
      font-weight: 800;
      font-size: 8.5px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 7px 8px;
      border: 1px solid #1e3a5f;
      text-align: left;
    }
    table.inv-table td {
      padding: 7px 8px;
      border-bottom: 1px solid #cbd5e1;
      border-left: 1px solid #e2e8f0;
      border-right: 1px solid #e2e8f0;
      vertical-align: top;
    }
    table.inv-table tbody tr:nth-child(even) { background: #f8fafc; }

    /* WEIGHING TABLE */
    table.weigh-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5px;
      margin-bottom: 12px;
    }
    table.weigh-table thead { display: table-header-group; }
    table.weigh-table tr { page-break-inside: avoid; }
    table.weigh-table th {
      background: #1e3a5f;
      color: #ffffff;
      font-weight: 800;
      font-size: 8px;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      padding: 5.5px 6px;
      border: 1px solid #1e3a5f;
      text-align: left;
    }
    table.weigh-table td {
      padding: 4px 6px;
      border-bottom: 1px solid #e2e8f0;
      border-left: 1px solid #f1f5f9;
      border-right: 1px solid #f1f5f9;
      vertical-align: middle;
    }
    table.weigh-table tbody tr:nth-child(even) { background: #f8fafc; }
    table.weigh-table tr.total-row td {
      background: #eff6ff !important;
      font-weight: 900;
      border-top: 2px solid #1e3a8a;
      border-bottom: 2px solid #1e3a8a;
      padding: 6px;
      font-size: 9px;
      color: #0f172a;
    }

    /* BOTTOM SUMMARY */
    .bottom-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 18px;
      page-break-inside: avoid;
    }
    .bottom-left {
      flex: 1;
      space-y: 10px;
    }
    .greeting {
      font-style: italic;
      font-weight: 700;
      color: #b91c1c;
      font-size: 9.8px;
      margin-bottom: 10px;
      padding: 6px 10px;
      background: #fef2f2;
      border-left: 3px solid #dc2626;
      border-radius: 4px;
    }
    .bank-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      padding: 10px 12px;
      font-size: 9.5px;
    }
    .bank-title {
      font-weight: 700;
      color: #475569;
      margin-bottom: 3px;
    }
    .bank-acc {
      font-family: Consolas, 'Courier New', monospace;
      font-size: 14px;
      font-weight: 900;
      color: #1e3a8a;
      letter-spacing: 0.8px;
      margin: 2px 0;
    }
    .bank-holder {
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
    }

    .totals-box {
      width: 265px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
    }
    .totals-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
    }
    .totals-table td {
      padding: 5.5px 9px;
      border-bottom: 1px solid #e2e8f0;
    }
    .totals-table tr:last-child td { border-bottom: none; }
    .totals-label { color: #334155; font-weight: 700; }
    .totals-disc { color: #dc2626; font-style: italic; font-weight: 700; }
    .totals-rp { width: 26px; color: #64748b; font-weight: 600; }
    .totals-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
    .grand-row td {
      background: #1e3a5f;
      color: #ffffff !important;
      font-weight: 900 !important;
      font-size: 11px;
      padding: 8px 9px;
    }

    /* KWITANSI BOX */
    .kwitansi-box {
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      padding: 14px;
      margin-bottom: 16px;
      font-size: 10.5px;
      line-height: 1.7;
    }

    /* WEIGHING HEADER */
    .weigh-title-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2.5px solid #1e3a8a;
      padding-bottom: 8px;
      margin-bottom: 12px;
      position: relative;
    }
    .weigh-title-bar::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5px;
      height: 1.5px;
      background: #d97706;
    }
    .weigh-title {
      font-size: 17px;
      font-weight: 900;
      letter-spacing: 0.6px;
      color: #0f172a;
      margin: 0;
    }
    .party-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 12px;
    }
    .party-card {
      border: 1px solid #cbd5e1;
      border-radius: 7px;
      background: #f8fafc;
      padding: 8px 12px;
    }
    .party-role {
      font-size: 8px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #1e3a8a;
      margin-bottom: 3px;
    }
    .party-pic { font-size: 10px; font-weight: 700; color: #334155; }
    .party-co { font-size: 11.5px; font-weight: 900; color: #0f172a; text-transform: uppercase; margin-top: 1px; }
    .party-loc { font-size: 9px; color: #475569; margin-top: 1px; }

    .sign-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 26px;
      page-break-inside: avoid;
    }
    .sign-box {
      width: 210px;
      text-align: center;
      font-size: 9.8px;
    }
    .sign-head {
      font-weight: 800;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      color: #0f172a;
    }
    .sign-space { height: 60px; }
    .sign-name {
      font-weight: 900;
      text-transform: uppercase;
      border-top: 1px solid #0f172a;
      padding-top: 4px;
      display: inline-block;
      min-width: 150px;
    }
    .sign-role { font-size: 8.5px; color: #475569; margin-top: 2px; }

    .c { text-align: center !important; }
    .r { text-align: right !important; }
    .num { font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .bold { font-weight: 700; }
    .mono { font-family: Consolas, 'Courier New', monospace; }
    .muted { color: #475569; }
    .sub { font-size: 8px; color: #64748b; margin-top: 2px; }
    .page-break { page-break-before: always; }
  </style>
</head>
<body>
  <!-- PAGE 1: INVOICE / NOTA / KWITANSI -->
  <div class="inv-header">
    <div class="brand-col">
      <div style="flex-shrink:0">${getShieldSVG(companyName)}</div>
      <div>
        <h1 class="brand-name">${escHtml(companyName)}</h1>
        <div class="brand-office-label">Kantor</div>
        <div class="brand-info">${escHtml(address)}${phone ? `\nTlp. ${escHtml(phone)}` : ''}${email ? `\nEmail: ${escHtml(email)}` : ''}</div>
      </div>
    </div>

    <div class="right-col">
      <div class="doc-badge">${escHtml(doc.doc_type)}</div>
      <div class="meta-pill-box">
        <table>
          <tr><td class="meta-k">Date</td><td>:</td><td class="meta-v">${escHtml(fmtShortDate(doc.doc_date))}</td></tr>
          <tr><td class="meta-k">No</td><td>:</td><td class="meta-v">${escHtml(doc.doc_number)}</td></tr>
          ${doc.due_date ? `<tr><td class="meta-k">Due</td><td>:</td><td class="meta-v">${escHtml(fmtShortDate(doc.due_date))}</td></tr>` : ''}
        </table>
      </div>
    </div>
  </div>

  <div class="recipient-row">
    <div class="to-box">
      <div class="to-label">Kepada Yth :</div>
      <div class="to-name">${escHtml(doc.recipient_name)}</div>
      ${doc.purchaser_name ? `<div class="to-addr"><strong>Attn / Purchaser:</strong> ${escHtml(doc.purchaser_name)}</div>` : ''}
      ${doc.recipient_address ? `<div class="to-addr">${escHtml(doc.recipient_address)}</div>` : ''}
      ${doc.recipient_phone ? `<div class="to-addr">Telp: ${escHtml(doc.recipient_phone)}</div>` : ''}
    </div>
  </div>

  ${
    isKwitansi
      ? `
  <div class="kwitansi-box">
    <div><span class="muted">Telah diterima dari:</span> <strong>${escHtml(doc.recipient_name)}</strong></div>
    <div><span class="muted">Uang sejumlah:</span> <strong style="color:#1e3a8a;font-style:italic">${escHtml(terbilang(grandTotal))}</strong></div>
    <div><span class="muted">Untuk pembayaran:</span> <strong>${escHtml(doc.purpose || '-')}</strong></div>
    <div><span class="muted">Nominal:</span> <strong style="font-size:13px">${escHtml(formatRupiah(grandTotal))}</strong></div>
  </div>`
      : `
  <table class="inv-table">
    <thead>
      <tr>
        <th class="c" style="width:105px">Tgl</th>
        <th>Description</th>
        <th class="r" style="width:72px">Qtt</th>
        <th class="c" style="width:54px">Unit</th>
        <th class="r" style="width:100px">Price</th>
        <th class="r" style="width:120px">Sub Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml || '<tr><td colspan="6" class="c muted">Tidak ada rincian item</td></tr>'}
    </tbody>
  </table>`
  }

  <div class="bottom-grid">
    <div class="bottom-left">
      <div class="greeting">${escHtml(greetingText)}</div>
      <div class="bank-card">
        <div class="bank-title">Pembayaran dapat di Transfer ke ${escHtml(bankName)} :</div>
        <div class="bank-acc">${escHtml(bankAccount)}</div>
        <div class="bank-holder">A.n ${escHtml(bankHolder)}</div>
      </div>
    </div>

    <div class="totals-box">
      <table class="totals-table">
        ${
          !isKwitansi
            ? `
        <tr>
          <td class="totals-label">Total</td>
          <td class="totals-rp">Rp.</td>
          <td class="totals-val">${escHtml(fmtNumRp(subtotal))}</td>
        </tr>
        <tr>
          <td class="totals-label">DP 1</td>
          <td class="totals-rp">Rp.</td>
          <td class="totals-val">${dp1 > 0 ? escHtml(fmtNumRp(dp1)) : ''}</td>
        </tr>
        <tr>
          <td class="totals-label">DP 2</td>
          <td class="totals-rp">Rp.</td>
          <td class="totals-val">${dp2 > 0 ? escHtml(fmtNumRp(dp2)) : ''}</td>
        </tr>
        <tr>
          <td class="totals-disc">Disc / Retur :</td>
          <td class="totals-rp">Rp.</td>
          <td class="totals-val">${discount > 0 ? escHtml(fmtNumRp(discount)) : ''}</td>
        </tr>
        ${
          taxPercent > 0
            ? `<tr>
                <td class="totals-label">PPN (${taxPercent}%)</td>
                <td class="totals-rp">Rp.</td>
                <td class="totals-val">${escHtml(fmtNumRp(taxAmount))}</td>
              </tr>`
            : ''
        }`
            : ''
        }
        <tr class="grand-row">
          <td>Grand Total :</td>
          <td>Rp.</td>
          <td class="r num">${escHtml(fmtNumRp(grandTotal))}</td>
        </tr>
      </table>
    </div>
  </div>

  <div class="sign-wrap">
    <div class="sign-box">
      <div class="muted" style="margin-bottom:2px">${city ? `${escHtml(city)}, ` : ''}${escHtml(formatDateID(doc.doc_date))}</div>
      <div class="sign-head">HORMAT KAMI</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escHtml(doc.signed_by || doc.seller_name || companySettings.leader_name || 'Administrator')}</div>
      ${doc.signed_title ? `<div class="sign-role">${escHtml(doc.signed_title)}</div>` : ''}
    </div>
  </div>

  ${
    weighing.length > 0
      ? `
  <!-- PAGE 2+: DATA PENIMBANGAN -->
  <div class="page-break">
    <div class="weigh-title-bar">
      <div>
        <h2 class="weigh-title">DATA PENIMBANGAN</h2>
        <div class="muted" style="font-size:8.5px">Lampiran Resmi Invoice No: <strong>${escHtml(doc.doc_number)}</strong> &bull; Tanggal: ${escHtml(fmtShortDate(doc.doc_date))}</div>
      </div>
      <div class="r" style="font-size:8.5px">
        <div class="bold">${escHtml(companyName)}</div>
        <div class="muted">${weighing.length} Record Penimbangan</div>
      </div>
    </div>

    <div class="party-grid">
      <div class="party-card">
        <div class="party-role">Purchaser</div>
        ${doc.purchaser_name ? `<div class="party-pic">${escHtml(doc.purchaser_name)}</div>` : ''}
        <div class="party-co">${escHtml(doc.recipient_name)}</div>
        ${doc.recipient_address ? `<div class="party-loc">${escHtml(doc.recipient_address)}</div>` : ''}
      </div>
      <div class="party-card">
        <div class="party-role">Seller</div>
        <div class="party-pic">${escHtml(sellerDisplayName)}</div>
        <div class="party-co">${escHtml(companyName)}</div>
        <div class="party-loc">${escHtml(city || address)}</div>
      </div>
    </div>

    <table class="weigh-table">
      <thead>
        <tr>
          <th class="c" style="width:28px">No</th>
          <th class="c" style="width:68px">Tanggal</th>
          <th>Jenis Barang</th>
          <th class="c" style="width:68px">No Record</th>
          <th class="c" style="width:76px">No Pol</th>
          <th class="r" style="width:54px">Netto</th>
          <th class="c" style="width:36px">Unit</th>
          <th class="r" style="width:82px">Price</th>
          <th class="r" style="width:94px">Sub Total</th>
        </tr>
      </thead>
      <tbody>
        ${weighRowsHtml}
        <tr class="total-row">
          <td colspan="5" class="r">TOTAL :</td>
          <td class="r num">${escHtml(formatNumberID(weighTotalNetto))}</td>
          <td class="c">${escHtml(weighDefaultUnit)}</td>
          <td class="r num nowrap">${allSamePrice ? `Rp ${escHtml(fmtNumRp(weighFirstPrice))}` : ''}</td>
          <td class="r num nowrap">Rp ${escHtml(fmtNumRp(weighTotalSub))}</td>
        </tr>
      </tbody>
    </table>

    <div class="sign-wrap">
      <div class="sign-box">
        <div class="sign-head">HORMAT KAMI</div>
        <div class="sign-space"></div>
        <div class="sign-name">${escHtml(doc.signed_by || doc.seller_name || companySettings.leader_name || 'Administrator')}</div>
        ${doc.signed_title ? `<div class="sign-role">${escHtml(doc.signed_title)}</div>` : ''}
      </div>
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
