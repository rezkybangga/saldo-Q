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

function getCompanyInitials(companyName) {
  const words = String(companyName || 'SQ')
    .replace(/^(CV\.?|PT\.?|UD\.?|FA\.?)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'SQ';
}

function cleanPersonName(name) {
  return String(name || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim();
}

export function printInvoicePDF(doc, companySettings = {}, directorName = '') {
  if (!doc) return;

  const companyName = companySettings.company_name || '-';
  const tagline = companySettings.tagline || '';
  const address = companySettings.address || '-';
  const phone = companySettings.phone || '';
  const email = companySettings.email || '';
  const city = companySettings.city || '';
  const bankName = companySettings.bank_name || '-';
  const bankAccount = companySettings.bank_account || '-';
  const bankHolder = companySettings.bank_holder || companyName;
  const initials = getCompanyInitials(companyName);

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
    (doc.notes && doc.notes.trim()) || 'Terima kasih atas kepercayaan dan kerja sama Anda.';

  const itemRowsHtml = items
    .map(
      (it) => `
      <tr>
        <td class="nowrap muted">${escHtml(it.item_date || fmtShortDate(doc.doc_date))}</td>
        <td>
          <div class="item-title">${escHtml(it.item_name)}</div>
          ${it.description ? `<div class="item-sub">${escHtml(it.description)}</div>` : ''}
        </td>
        <td class="r num medium">${escHtml(formatNumberID(it.qty || 0))}</td>
        <td class="c muted">${escHtml(it.unit || 'Ton')}</td>
        <td class="r num nowrap">Rp ${escHtml(fmtNumRp(it.unit_price || 0))}</td>
        <td class="r num bold nowrap">Rp ${escHtml(fmtNumRp(it.total_price || Number(it.qty || 0) * Number(it.unit_price || 0)))}</td>
      </tr>`
    )
    .join('');

  const weighTotalNetto = weighing.reduce((s, r) => s + Number(r.netto || 0), 0);
  const weighTotalSub = weighing.reduce(
    (s, r) => s + Number(r.sub_total || Math.round(Number(r.netto || 0) * Number(r.price || 0))),
    0
  );
  const weighDefaultUnit = weighing[0]?.unit || 'Ton';
  const weighFirstPrice = weighing[0]?.price || 0;
  const allSamePrice =
    weighing.length > 0 && weighing.every((r) => Number(r.price || 0) === Number(weighFirstPrice));

  const weighRowsHtml = weighing
    .map((r, idx) => {
      const sub = Number(r.sub_total || Math.round(Number(r.netto || 0) * Number(r.price || 0)));
      return `
        <tr>
          <td class="c num muted">${idx + 1}</td>
          <td class="nowrap num muted">${escHtml(fmtShortDate(r.tanggal))}</td>
          <td class="medium">${escHtml(r.jenis_barang || '-')}</td>
          <td class="c mono nowrap">${escHtml(r.no_record || '-')}</td>
          <td class="c mono medium nowrap">${escHtml(r.no_pol || '-')}</td>
          <td class="r num medium">${escHtml(formatNumberID(r.netto || 0))}</td>
          <td class="c muted">${escHtml(r.unit || 'Ton')}</td>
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
      margin: 16mm 16mm 18mm 16mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif;
      color: #334155;
      background: #ffffff;
      font-size: 10px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* LETTERHEAD — CLEAN EDITORIAL CORPORATE */
    .letterhead {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 16px;
      border-bottom: 1.5px solid #1b365d;
      margin-bottom: 20px;
    }
    .brand-wrap {
      display: flex;
      align-items: flex-start;
      gap: 13px;
      max-width: 58%;
    }
    .monogram {
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      background: #1b365d;
      border-bottom: 3px solid #0d9488;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.8px;
      border-radius: 3px;
      margin-top: 2px;
    }
    .company-name {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.3px;
      color: #1b365d;
      text-transform: uppercase;
      line-height: 1.25;
    }
    .company-tag {
      font-size: 8.5px;
      color: #0f766e;
      margin-top: 1px;
      margin-bottom: 5px;
    }
    .company-contact {
      font-size: 8.8px;
      color: #475569;
      line-height: 1.45;
      white-space: pre-line;
    }

    .doc-head-right {
      text-align: right;
      min-width: 36%;
    }
    .doc-title {
      font-size: 23px;
      font-weight: 300;
      letter-spacing: 3.5px;
      text-transform: uppercase;
      color: #1b365d;
      line-height: 1;
      margin: 0 0 10px 0;
    }
    .meta-table {
      margin-left: auto;
      border-collapse: collapse;
      font-size: 9px;
    }
    .meta-table td {
      padding: 2px 0;
    }
    .meta-k {
      color: #64748b;
      padding-right: 12px !important;
      text-align: right;
    }
    .meta-v {
      color: #1e293b;
      font-weight: 600;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    /* BILLING BAND — DIRECTLY ON PAPER, NO BOXES */
    .billing-band {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 28px;
      margin-bottom: 22px;
    }
    .bill-to {
      flex: 1;
      max-width: 60%;
    }
    .eyebrow {
      font-size: 8px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #0f766e;
      margin-bottom: 5px;
    }
    .client-name {
      font-size: 12.5px;
      font-weight: 700;
      color: #1e293b;
      text-transform: uppercase;
      line-height: 1.3;
    }
    .client-detail {
      font-size: 9px;
      color: #475569;
      margin-top: 3px;
      line-height: 1.45;
      white-space: pre-line;
    }
    .bill-amount-panel {
      text-align: right;
      padding-left: 20px;
      border-left: 1.5px solid #cbd5e1;
    }
    .bill-amount-value {
      font-size: 16px;
      font-weight: 700;
      color: #0f766e;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.2px;
    }
    .bill-status {
      display: inline-block;
      margin-top: 5px;
      font-size: 8px;
      font-weight: 600;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: #1b365d;
      border-bottom: 1.5px solid #0d9488;
      padding-bottom: 1px;
    }

    /* MAIN ITEM TABLE — REFINED HAIRLINES */
    table.inv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      font-size: 9.4px;
    }
    table.inv-table thead { display: table-header-group; }
    table.inv-table tr { page-break-inside: avoid; }
    table.inv-table th {
      font-size: 8px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: #1b365d;
      padding: 8px 6px;
      border-top: 1.5px solid #1b365d;
      border-bottom: 1px solid #1b365d;
      background: #f1f5f9;
      text-align: left;
    }
    table.inv-table td {
      padding: 10px 6px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
      color: #334155;
    }
    .item-title {
      font-weight: 600;
      color: #1e293b;
    }
    .item-sub {
      font-size: 8.3px;
      color: #64748b;
      margin-top: 2px;
    }

    /* KWITANSI STATEMENT */
    .kwitansi-panel {
      border-top: 1.5px solid #1b365d;
      border-bottom: 1.5px solid #1b365d;
      background: #f8fafc;
      padding: 14px 8px;
      margin-bottom: 20px;
      font-size: 10px;
    }
    .kwitansi-table {
      width: 100%;
      border-collapse: collapse;
    }
    .kwitansi-table td {
      padding: 4px 0;
      vertical-align: top;
    }
    .kwitansi-k {
      width: 145px;
      color: #64748b;
    }
    .kwitansi-v {
      color: #1e293b;
      font-weight: 600;
    }

    /* SUMMARY & PAYMENT SPLIT */
    .summary-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 28px;
      page-break-inside: avoid;
      margin-top: 4px;
    }
    .payment-col {
      flex: 1;
      max-width: 54%;
    }
    .payment-block {
      border-left: 2.5px solid #0d9488;
      padding-left: 11px;
      margin-bottom: 12px;
    }
    .bank-name {
      font-size: 9px;
      color: #475569;
    }
    .bank-acc {
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 13px;
      font-weight: 700;
      color: #1b365d;
      letter-spacing: 0.6px;
      margin: 2px 0;
    }
    .bank-holder {
      font-size: 9px;
      font-weight: 600;
      color: #1e293b;
      text-transform: uppercase;
    }
    .terbilang-line {
      font-size: 8.5px;
      color: #0f766e;
      font-style: italic;
      margin-bottom: 8px;
      line-height: 1.45;
    }
    .note-line {
      font-size: 8.8px;
      color: #475569;
      line-height: 1.45;
    }

    .totals-col {
      width: 248px;
      flex-shrink: 0;
    }
    .totals-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.3px;
    }
    .totals-table td {
      padding: 5px 4px;
      border-bottom: 1px solid #f1f5f9;
    }
    .t-label { color: #475569; }
    .t-rp { width: 22px; color: #64748b; text-align: left; }
    .t-val {
      text-align: right;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: #1e293b;
    }
    .t-disc { color: #be123c; }
    .grand-row td {
      border-top: 1.5px solid #1b365d;
      border-bottom: 1.5px solid #1b365d;
      background: #eef4fb;
      padding: 8px 4px;
      font-size: 10.5px;
      font-weight: 700;
      color: #1b365d;
    }
    .grand-row td.num {
      color: #0f766e;
    }

    /* SIGNATURE */
    .sign-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 34px;
      page-break-inside: avoid;
    }
    .sign-box {
      width: 200px;
      text-align: center;
      font-size: 9.2px;
    }
    .sign-city {
      color: #64748b;
      margin-bottom: 2px;
    }
    .sign-head {
      color: #1b365d;
      font-weight: 600;
    }
    .sign-space {
      height: 64px;
    }
    .sign-name {
      font-weight: 700;
      text-transform: uppercase;
      color: #1b365d;
      border-top: 1px solid #1b365d;
      padding-top: 5px;
      display: inline-block;
      min-width: 165px;
      letter-spacing: 0.3px;
    }
    .sign-role {
      font-size: 8.3px;
      color: #0f766e;
      margin-top: 2px;
    }

    /* PAGE 2+: DATA PENIMBANGAN */
    .page-break { page-break-before: always; }
    .weigh-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 10px;
      border-bottom: 1.5px solid #1b365d;
      margin-bottom: 14px;
    }
    .weigh-title {
      font-size: 15px;
      font-weight: 600;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: #1b365d;
      margin: 0;
    }
    .weigh-sub {
      font-size: 8.5px;
      color: #64748b;
      margin-top: 2px;
    }
    .party-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
    }
    .party-right {
      border-left: 1.5px solid #cbd5e1;
      padding-left: 20px;
    }
    .party-pic {
      font-size: 9.8px;
      font-weight: 600;
      color: #1e293b;
    }
    .party-co {
      font-size: 10.5px;
      font-weight: 700;
      color: #1b365d;
      text-transform: uppercase;
      margin-top: 1px;
    }
    .party-loc {
      font-size: 8.6px;
      color: #475569;
      margin-top: 1px;
    }

    table.weigh-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.4px;
      margin-bottom: 14px;
    }
    table.weigh-table thead { display: table-header-group; }
    table.weigh-table tr { page-break-inside: avoid; }
    table.weigh-table th {
      font-size: 7.6px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1b365d;
      padding: 6px 5px;
      border-top: 1.5px solid #1b365d;
      border-bottom: 1px solid #1b365d;
      background: #f1f5f9;
      text-align: left;
    }
    table.weigh-table td {
      padding: 4.5px 5px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
      color: #334155;
    }
    table.weigh-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    table.weigh-table tr.total-row td {
      background: #eef4fb !important;
      font-weight: 700;
      border-top: 1.5px solid #1b365d;
      border-bottom: 1.5px solid #1b365d;
      padding: 6.5px 5px;
      font-size: 8.8px;
      color: #1b365d;
    }

    .doc-footnote {
      margin-top: 26px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 7.8px;
      color: #94a3b8;
    }

    .c { text-align: center !important; }
    .r { text-align: right !important; }
    .num { font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .bold { font-weight: 700; }
    .medium { font-weight: 600; }
    .mono { font-family: 'Consolas', 'Courier New', monospace; }
    .muted { color: #64748b; }
  </style>
</head>
<body>
  <!-- HALAMAN 1: INVOICE / NOTA / KWITANSI -->
  <div class="letterhead">
    <div class="brand-wrap">
      <div class="monogram">${escHtml(initials)}</div>
      <div>
        <h1 class="company-name">${escHtml(companyName)}</h1>
        ${tagline ? `<div class="company-tag">${escHtml(tagline)}</div>` : ''}
        <div class="company-contact">${escHtml(address)}${phone ? `\nTelp. ${escHtml(phone)}` : ''}${email ? `  ·  ${escHtml(email)}` : ''}</div>
      </div>
    </div>

    <div class="doc-head-right">
      <div class="doc-title">${escHtml(doc.doc_type)}</div>
      <table class="meta-table">
        <tr>
          <td class="meta-k">No. Dokumen</td>
          <td class="meta-v mono">${escHtml(doc.doc_number)}</td>
        </tr>
        <tr>
          <td class="meta-k">Tanggal</td>
          <td class="meta-v">${escHtml(fmtShortDate(doc.doc_date))}</td>
        </tr>
        ${
          doc.due_date
            ? `<tr>
                <td class="meta-k">Jatuh Tempo</td>
                <td class="meta-v">${escHtml(fmtShortDate(doc.due_date))}</td>
              </tr>`
            : ''
        }
      </table>
    </div>
  </div>

  <div class="billing-band">
    <div class="bill-to">
      <div class="eyebrow">Kepada Yth.</div>
      <div class="client-name">${escHtml(doc.recipient_name)}</div>
      ${doc.purchaser_name ? `<div class="client-detail">Up. ${escHtml(doc.purchaser_name)}</div>` : ''}
      ${doc.recipient_address ? `<div class="client-detail">${escHtml(doc.recipient_address)}</div>` : ''}
      ${doc.recipient_phone ? `<div class="client-detail">Telp. ${escHtml(doc.recipient_phone)}</div>` : ''}
    </div>

    <div class="bill-amount-panel">
      <div class="eyebrow">Total Tagihan</div>
      <div class="bill-amount-value">Rp ${escHtml(fmtNumRp(grandTotal))}</div>
      ${doc.status ? `<div class="bill-status">${escHtml(doc.status)}</div>` : ''}
    </div>
  </div>

  ${
    isKwitansi
      ? `
  <div class="kwitansi-panel">
    <table class="kwitansi-table">
      <tr>
        <td class="kwitansi-k">Telah diterima dari</td>
        <td class="kwitansi-v">: ${escHtml(doc.recipient_name)}</td>
      </tr>
      <tr>
        <td class="kwitansi-k">Uang sejumlah</td>
        <td class="kwitansi-v" style="font-style:italic">: ${escHtml(terbilang(grandTotal))}</td>
      </tr>
      <tr>
        <td class="kwitansi-k">Untuk pembayaran</td>
        <td class="kwitansi-v">: ${escHtml(doc.purpose || '-')}</td>
      </tr>
      <tr>
        <td class="kwitansi-k">Nominal</td>
        <td class="kwitansi-v">: ${escHtml(formatRupiah(grandTotal))}</td>
      </tr>
    </table>
  </div>`
      : `
  <table class="inv-table">
    <thead>
      <tr>
        <th style="width:108px">Periode / Tgl</th>
        <th>Uraian / Description</th>
        <th class="r" style="width:68px">Qtt</th>
        <th class="c" style="width:52px">Unit</th>
        <th class="r" style="width:98px">Harga Satuan</th>
        <th class="r" style="width:116px">Sub Total</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml || '<tr><td colspan="6" class="c muted">Tidak ada rincian item</td></tr>'}
    </tbody>
  </table>`
  }

  <div class="summary-grid">
    <div class="payment-col">
      <div class="eyebrow">Informasi Pembayaran</div>
      <div class="payment-block">
        <div class="bank-name">Transfer ke ${escHtml(bankName)}</div>
        <div class="bank-acc">${escHtml(bankAccount)}</div>
        <div class="bank-holder">a.n. ${escHtml(bankHolder)}</div>
      </div>
      <div class="terbilang-line">Terbilang: ${escHtml(terbilang(grandTotal))}</div>
      <div class="note-line">${escHtml(greetingText)}</div>
    </div>

    <div class="totals-col">
      <table class="totals-table">
        ${
          !isKwitansi
            ? `
        <tr>
          <td class="t-label">Subtotal</td>
          <td class="t-rp">Rp</td>
          <td class="t-val">${escHtml(fmtNumRp(subtotal))}</td>
        </tr>
        ${
          dp1 > 0
            ? `<tr>
                <td class="t-label">DP 1</td>
                <td class="t-rp">Rp</td>
                <td class="t-val">(${escHtml(fmtNumRp(dp1))})</td>
              </tr>`
            : `<tr>
                <td class="t-label">DP 1</td>
                <td class="t-rp">Rp</td>
                <td class="t-val muted">-</td>
              </tr>`
        }
        ${
          dp2 > 0
            ? `<tr>
                <td class="t-label">DP 2</td>
                <td class="t-rp">Rp</td>
                <td class="t-val">(${escHtml(fmtNumRp(dp2))})</td>
              </tr>`
            : `<tr>
                <td class="t-label">DP 2</td>
                <td class="t-rp">Rp</td>
                <td class="t-val muted">-</td>
              </tr>`
        }
        <tr>
          <td class="t-label ${discount > 0 ? 't-disc' : ''}">Disc / Retur</td>
          <td class="t-rp">Rp</td>
          <td class="t-val ${discount > 0 ? 't-disc' : 'muted'}">${discount > 0 ? `(${escHtml(fmtNumRp(discount))})` : '-'}</td>
        </tr>
        ${
          taxPercent > 0
            ? `<tr>
                <td class="t-label">PPN (${taxPercent}%)</td>
                <td class="t-rp">Rp</td>
                <td class="t-val">${escHtml(fmtNumRp(taxAmount))}</td>
              </tr>`
            : ''
        }`
            : ''
        }
        <tr class="grand-row">
          <td>Grand Total</td>
          <td>Rp</td>
          <td class="r num">${escHtml(fmtNumRp(grandTotal))}</td>
        </tr>
      </table>
    </div>
  </div>

  ${
    weighing.length === 0
      ? `
  <div class="sign-wrap">
    <div class="sign-box">
      <div class="sign-city">${city ? `${escHtml(city)}, ` : ''}${escHtml(formatDateID(doc.doc_date))}</div>
      <div class="sign-head">Hormat kami,</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escHtml(doc.signed_by || sellerDisplayName)}</div>
      ${doc.signed_title ? `<div class="sign-role">${escHtml(doc.signed_title)}</div>` : ''}
    </div>
  </div>`
      : ''
  }

  <div class="doc-footnote">
    <span>${escHtml(companyName)}</span>
    <span>Dokumen ${escHtml(doc.doc_type)} No. ${escHtml(doc.doc_number)}</span>
  </div>

  ${
    weighing.length > 0
      ? `
  <!-- HALAMAN 2+: LAMPIRAN DATA PENIMBANGAN -->
  <div class="page-break">
    <div class="weigh-header">
      <div>
        <h2 class="weigh-title">Data Penimbangan</h2>
        <div class="weigh-sub">Lampiran ${escHtml(doc.doc_type)} No. ${escHtml(doc.doc_number)} &middot; Tanggal ${escHtml(fmtShortDate(doc.doc_date))}</div>
      </div>
      <div class="r" style="font-size:8.5px">
        <div class="bold" style="color:#1b365d">${escHtml(companyName)}</div>
        <div class="muted">${weighing.length} Record Timbangan</div>
      </div>
    </div>

    <div class="party-row">
      <div>
        <div class="eyebrow">Purchaser</div>
        ${doc.purchaser_name ? `<div class="party-pic">${escHtml(doc.purchaser_name)}</div>` : ''}
        <div class="party-co">${escHtml(doc.recipient_name)}</div>
        ${doc.recipient_address ? `<div class="party-loc">${escHtml(doc.recipient_address)}</div>` : ''}
      </div>
      <div class="party-right">
        <div class="eyebrow">Seller</div>
        <div class="party-pic">${escHtml(sellerDisplayName)}</div>
        <div class="party-co">${escHtml(companyName)}</div>
        <div class="party-loc">${escHtml(city || address)}</div>
      </div>
    </div>

    <table class="weigh-table">
      <thead>
        <tr>
          <th class="c" style="width:28px">No</th>
          <th style="width:68px">Tanggal</th>
          <th>Jenis Barang</th>
          <th class="c" style="width:68px">No Record</th>
          <th class="c" style="width:78px">No Pol</th>
          <th class="r" style="width:54px">Netto</th>
          <th class="c" style="width:36px">Unit</th>
          <th class="r" style="width:82px">Price</th>
          <th class="r" style="width:94px">Sub Total</th>
        </tr>
      </thead>
      <tbody>
        ${weighRowsHtml}
        <tr class="total-row">
          <td colspan="5" class="r">TOTAL</td>
          <td class="r num">${escHtml(formatNumberID(weighTotalNetto))}</td>
          <td class="c">${escHtml(weighDefaultUnit)}</td>
          <td class="r num nowrap">${allSamePrice ? `Rp ${escHtml(fmtNumRp(weighFirstPrice))}` : ''}</td>
          <td class="r num nowrap">Rp ${escHtml(fmtNumRp(weighTotalSub))}</td>
        </tr>
      </tbody>
    </table>

    <div class="sign-wrap">
      <div class="sign-box">
        <div class="sign-city">${city ? `${escHtml(city)}, ` : ''}${escHtml(formatDateID(doc.doc_date))}</div>
        <div class="sign-head">Hormat kami,</div>
        <div class="sign-space"></div>
        <div class="sign-name">${escHtml(doc.signed_by || sellerDisplayName)}</div>
        ${doc.signed_title ? `<div class="sign-role">${escHtml(doc.signed_title)}</div>` : ''}
      </div>
    </div>

    <div class="doc-footnote">
      <span>${escHtml(companyName)}</span>
      <span>Lampiran Data Penimbangan &middot; ${escHtml(doc.doc_number)}</span>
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
