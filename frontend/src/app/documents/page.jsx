'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { formatDateID, formatNumberID, formatRupiah, terbilang, todayISO } from '@/lib/format';
import { printInvoicePDF } from '@/lib/invoicePdfPrint';
import { AppLoader } from '@/components/AppLoader';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const DOC_TYPE_META = {
  NOTA: {
    title: 'Nota Penjualan',
    badge: 'Nota',
    desc: 'Pencatatan dan cetak Nota penjualan tunai maupun kredit per periode tanggal.',
    createLabel: 'Buat Nota',
    buttonVariant: 'default',
    emptyText: 'Belum ada data Nota pada periode ini.',
  },
  KWITANSI: {
    title: 'Kwitansi Pembayaran',
    badge: 'Kwitansi',
    desc: 'Tanda bukti resmi penerimaan pembayaran (Kwitansi) perusahaan per periode tanggal.',
    createLabel: 'Buat Kwitansi',
    buttonVariant: 'success',
    emptyText: 'Belum ada data Kwitansi pada periode ini.',
  },
  INVOICE: {
    title: 'Invoice Penjualan',
    badge: 'Invoice',
    desc: 'Invoice korporat lengkap dengan DP 1/DP 2, Disc/Retur, Lampiran Data Penimbangan, & cetak PDF profesional.',
    createLabel: 'Buat Invoice',
    buttonVariant: 'default',
    emptyText: 'Belum ada data Invoice pada periode ini.',
  },
};

function parseNumID(val) {
  if (val === null || val === undefined || val === '' || val === '-') return 0;
  let s = String(val).replace(/Rp/gi, '').replace(/IDR/gi, '').replace(/\s+/g, '').trim();
  if (!s || s === '-') return 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const MONTH_NAME_MAP = {
  jan: '01', januari: '01', january: '01',
  feb: '02', februari: '02', february: '02',
  mar: '03', maret: '03', march: '03',
  apr: '04', april: '04',
  mei: '05', may: '05',
  jun: '06', juni: '06', june: '06',
  jul: '07', juli: '07', july: '07',
  agu: '08', ags: '08', agustus: '08', aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  okt: '10', oktober: '10', oct: '10', october: '10',
  nov: '11', november: '11',
  des: '12', desember: '12', dec: '12', december: '12',
};

function toISODate(val) {
  if (!val) return '';
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyText = s.match(/^(\d{1,2})[\s\-\/]+([a-zA-Z]+)[\s\-\/]+(\d{2,4})$/);
  if (dmyText) {
    const dd = dmyText[1].padStart(2, '0');
    const mm = MONTH_NAME_MAP[dmyText[2].toLowerCase()];
    if (mm) {
      const yr = dmyText[3].length === 2 ? `20${dmyText[3]}` : dmyText[3];
      return `${yr}-${mm}-${dd}`;
    }
  }
  const dmyNum = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmyNum) {
    const dd = dmyNum[1].padStart(2, '0');
    const mm = dmyNum[2].padStart(2, '0');
    const yr = dmyNum[3].length === 2 ? `20${dmyNum[3]}` : dmyNum[3];
    return `${yr}-${mm}-${dd}`;
  }
  return '';
}

function fmtShortDate(iso) {
  if (!iso) return '-';
  const normalized = toISODate(iso);
  if (!normalized) return iso;
  const m = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}-${MONTHS_ID[Number(m[2]) - 1] || m[2]}-${m[1].slice(-2)}`;
}

function formatItemPeriod(startISO, endISO) {
  const s = toISODate(startISO);
  const e = toISODate(endISO);
  if (!s && !e) return '';
  const fmtOne = (iso) => {
    const [, y, m, d] = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return `${Number(d)} ${MONTHS_ID[Number(m) - 1] || m} ${y.slice(-2)}`;
  };
  if (s && (!e || s === e)) return fmtOne(s);
  if (!s && e) return fmtOne(e);
  const [, sy, sm, sd] = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const [, ey, em, ed] = e.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const sMon = MONTHS_ID[Number(sm) - 1] || sm;
  const eMon = MONTHS_ID[Number(em) - 1] || em;
  if (sy === ey && sm === em) {
    return `${Number(sd)} - ${Number(ed)} ${eMon} ${ey.slice(-2)}`;
  }
  if (sy === ey) {
    return `${Number(sd)} ${sMon} - ${Number(ed)} ${eMon} ${ey.slice(-2)}`;
  }
  return `${Number(sd)} ${sMon} ${sy.slice(-2)} - ${Number(ed)} ${eMon} ${ey.slice(-2)}`;
}

function parseItemPeriodToRange(periodStr) {
  const raw = String(periodStr || '').trim();
  if (!raw) return { start: '', end: '' };
  const single = toISODate(raw);
  if (single) return { start: single, end: '' };

  const rangeParts = raw.split(/\s*(?:s\/d|sd|to|–|—|\s-\s)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (rangeParts.length === 2) {
    const endIso = toISODate(rangeParts[1]);
    let startIso = toISODate(rangeParts[0]);
    if (!startIso && endIso) {
      const endMatch = endIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const leftDayMonth = rangeParts[0].match(/^(\d{1,2})\s+([a-zA-Z]+)$/);
      const leftDayOnly = rangeParts[0].match(/^(\d{1,2})$/);
      if (leftDayMonth && endMatch) {
        const mm = MONTH_NAME_MAP[leftDayMonth[2].toLowerCase()];
        if (mm) startIso = `${endMatch[1]}-${mm}-${leftDayMonth[1].padStart(2, '0')}`;
      } else if (leftDayOnly && endMatch) {
        startIso = `${endMatch[1]}-${endMatch[2]}-${leftDayOnly[1].padStart(2, '0')}`;
      }
    }
    return { start: startIso || '', end: endIso || '' };
  }
  return { start: '', end: '' };
}

function findDefaultDirector(members) {
  if (!Array.isArray(members) || members.length === 0) return null;
  return (
    members.find(
      (m) =>
        Number(m.hierarchy_level) === 1 ||
        String(m.position_type || '').toUpperCase() === 'DIREKTUR' ||
        /direktur/i.test(m.position_title || '')
    ) || members[0]
  );
}

function parseWeighingPaste(text) {
  const lines = String(text || '').split(/\r?\n/);
  const rows = [];
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const cols = raw.includes('\t')
      ? raw.split('\t').map((c) => c.trim())
      : raw.split('|').map((c) => c.trim()).filter(Boolean);
    if (cols.length < 5) continue;
    const joined = cols.join(' ').toUpperCase();
    if (joined.includes('JENIS BARANG') || joined.includes('NO RECORD') || joined.includes('TOTAL')) continue;

    // Supports either starting with No (col 0 = number) or starting directly with Tanggal
    const hasNoCol = /^\d+$/.test(cols[0]) && cols.length >= 7;
    const offset = hasNoCol ? 1 : 0;

    const tanggal = toISODate(cols[offset]) || todayISO();
    const jenis_barang = cols[offset + 1] || '';
    const no_record = cols[offset + 2] || '';
    const no_pol = (cols[offset + 3] || '').toUpperCase();
    const netto = parseNumID(cols[offset + 4]);
    let unit = 'Ton';
    let price = 0;

    // Handle optional Unit column between Netto and Price
    const nextCol = cols[offset + 5] || '';
    if (nextCol && !/\d/.test(nextCol)) {
      unit = nextCol;
      price = parseNumID(cols[offset + 6]);
    } else {
      price = parseNumID(nextCol);
    }

    if (!jenis_barang && netto <= 0) continue;
    rows.push({
      tanggal,
      jenis_barang,
      no_record,
      no_pol,
      netto: netto > 0 ? String(netto).replace('.', ',') : '',
      unit: unit || 'Ton',
      price: price > 0 ? String(price) : '',
    });
  }
  return rows;
}

function cleanPersonName(name) {
  return String(name || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim();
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

function DocumentsPageContent() {
  const searchParams = useSearchParams();
  const rawType = (searchParams.get('type') || '').toUpperCase();
  const activeDocType = ['NOTA', 'KWITANSI', 'INVOICE'].includes(rawType) ? rawType : 'INVOICE';
  const typeMeta = DOC_TYPE_META[activeDocType];

  const { companySettings, setCompanySettings, loadSettings } = useApp();
  const [documents, setDocuments] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [structuralMembers, setStructuralMembers] = useState([]);
  const [stockItems, setStockItems] = useState([]);
  const [fleetVehicles, setFleetVehicles] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [showPasteWeighing, setShowPasteWeighing] = useState(false);
  const [pasteWeighText, setPasteWeighText] = useState('');

  const defaultDirector = findDefaultDirector(structuralMembers);
  const directorName = cleanPersonName(defaultDirector?.full_name || companySettings.leader_name || '');

  const createEmptyForm = useCallback(
    (type = 'INVOICE', presetStock = null) => {
      const defDirector = findDefaultDirector(structuralMembers);
      const lockedDirectorName = cleanPersonName(defDirector?.full_name || companySettings.leader_name || 'Administrator');
      const signerTitle = defDirector ? defDirector.position_title : companySettings.leader_title || 'Direktur';
      const today = todayISO();
      return {
        doc_type: type,
        doc_number: '',
        doc_date: today,
        due_date: '',
        contact_id: '',
        recipient_name: '',
        recipient_address: '',
        recipient_phone: '',
        purchaser_name: '',
        seller_name: lockedDirectorName,
        status: 'TERKIRIM',
        subtotal: 0,
        dp1: 0,
        dp2: 0,
        discount: 0,
        tax_percent: 0,
        payment_method: 'Transfer Bank',
        purpose: '',
        notes: type === 'INVOICE' ? 'TERIMA KASIH semoga tetap menjadi pelanggan kami.' : '',
        signed_by: lockedDirectorName,
        signed_title: signerTitle,
        items: presetStock
          ? [
              {
                stock_item_id: String(presetStock.id),
                item_date_start: today,
                item_date_end: '',
                item_date: formatItemPeriod(today, ''),
                item_name: presetStock.name,
                qty: 1,
                unit: presetStock.unit_name || 'Ton',
                unit_price: presetStock.default_price || 0,
                description: '',
              },
            ]
          : [
              {
                stock_item_id: '',
                item_date_start: today,
                item_date_end: '',
                item_date: formatItemPeriod(today, ''),
                item_name: '',
                qty: '',
                unit: 'Ton',
                unit_price: '',
                description: '',
              },
            ],
        weighing_records: [],
      };
    },
    [structuralMembers, companySettings]
  );

  const [form, setForm] = useState(() => createEmptyForm('INVOICE'));

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set('doc_type', activeDocType);
      if (search.trim()) params.set('q', search.trim());
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);

      const [docsData, contactData, structData, stkData, fleetData, settingsData] = await Promise.all([
        apiFetch(`/api/documents?${params.toString()}`),
        apiFetch('/api/contacts'),
        apiFetch('/api/structural?active_only=1'),
        apiFetch('/api/stock/items'),
        apiFetch('/api/fleet', { notifyError: false }),
        apiFetch('/api/settings', { notifyError: false }),
      ]);
      setDocuments(docsData || []);
      setContacts(contactData || []);
      setStructuralMembers(structData || []);
      setStockItems(stkData || []);
      setFleetVehicles(fleetData?.vehicles || []);
      if (settingsData) setCompanySettings(settingsData);
    } catch {
      // handled
    }
  }, [activeDocType, search, startDate, endDate, setCompanySettings]);

  const filteredTotalAmount = useMemo(
    () => documents.reduce((acc, doc) => acc + (Number(doc.total) || 0), 0),
    [documents]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle ?stock_item_id= from /stock page "Keluar via Invoice"
  useEffect(() => {
    if (stockItems.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('stock_item_id');
    if (sid) {
      const found = stockItems.find((s) => String(s.id) === String(sid));
      if (found) {
        setEditingId(null);
        setForm(createEmptyForm('INVOICE', found));
        setShowForm(true);
        window.history.replaceState({}, '', '/documents?type=INVOICE');
      }
    }
  }, [stockItems, createEmptyForm]);

  const openNew = (type) => {
    loadSettings();
    setEditingId(null);
    setShowPasteWeighing(false);
    setPasteWeighText('');
    setForm(createEmptyForm(type));
    setShowForm(true);
  };

  const openEdit = (doc) => {
    loadSettings();
    setEditingId(doc.id);
    setShowPasteWeighing(false);
    setPasteWeighText('');
    const defDirector = findDefaultDirector(structuralMembers);
    const lockedDirectorName = cleanPersonName(defDirector?.full_name || companySettings.leader_name || doc.seller_name || '');
    const matchedSigner = structuralMembers.find((m) => m.full_name === doc.signed_by) || defDirector;
    setForm({
      doc_type: doc.doc_type,
      doc_number: doc.doc_number,
      doc_date: doc.doc_date,
      due_date: doc.due_date || '',
      contact_id: doc.contact_id ? String(doc.contact_id) : '',
      recipient_name: doc.recipient_name,
      recipient_address: doc.recipient_address || '',
      recipient_phone: doc.recipient_phone || '',
      purchaser_name: doc.purchaser_name || '',
      seller_name: lockedDirectorName,
      status: doc.status,
      subtotal: doc.subtotal,
      dp1: doc.dp1 || 0,
      dp2: doc.dp2 || 0,
      discount: doc.discount || 0,
      tax_percent: doc.tax_percent || 0,
      payment_method: doc.payment_method || 'Transfer Bank',
      purpose: doc.purpose || '',
      notes: doc.notes || '',
      signed_by: doc.signed_by || defDirector?.full_name || '',
      signed_title: doc.signed_title || matchedSigner?.position_title || companySettings.leader_title || 'Direktur',
      items:
        doc.items && doc.items.length
          ? doc.items.map((it) => {
              const range = parseItemPeriodToRange(it.item_date);
              return {
                ...it,
                item_date_start: range.start,
                item_date_end: range.end,
                item_date: it.item_date || formatItemPeriod(range.start, range.end),
                qty: it.qty ? String(it.qty) : '',
                unit_price: it.unit_price ? String(it.unit_price) : '',
                stock_item_id: it.stock_item_id ? String(it.stock_item_id) : '',
              };
            })
          : [
              {
                stock_item_id: '',
                item_date_start: doc.doc_date || todayISO(),
                item_date_end: '',
                item_date: formatItemPeriod(doc.doc_date || todayISO(), ''),
                item_name: '',
                qty: '',
                unit: 'Ton',
                unit_price: '',
                description: '',
              },
            ],
      weighing_records: (doc.weighing_records || []).map((w) => ({
        tanggal: toISODate(w.tanggal) || doc.doc_date || todayISO(),
        jenis_barang: w.jenis_barang || '',
        no_record: w.no_record || '',
        no_pol: w.no_pol || '',
        netto: w.netto ? String(w.netto).replace('.', ',') : '',
        unit: w.unit || 'Ton',
        price: w.price ? String(w.price) : '',
      })),
    });
    setShowForm(true);
  };

  const pickContact = (cid) => {
    const c = contacts.find((x) => String(x.id) === String(cid));
    setForm((prev) => ({
      ...prev,
      contact_id: cid,
      recipient_name: c ? c.name : prev.recipient_name,
      recipient_address: c ? c.address : prev.recipient_address,
      recipient_phone: c ? c.phone : prev.recipient_phone,
      purchaser_name: c && c.pic_name ? c.pic_name : prev.purchaser_name,
    }));
  };

  const handleSelectSignedBy = (fullName) => {
    const m = structuralMembers.find((x) => x.full_name === fullName);
    setForm((prev) => ({
      ...prev,
      signed_by: fullName,
      signed_title: m ? m.position_title : prev.signed_title || companySettings.leader_title || 'Direktur',
    }));
  };

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        if ('item_date_start' in patch || 'item_date_end' in patch) {
          next.item_date = formatItemPeriod(next.item_date_start, next.item_date_end);
        }
        return next;
      }),
    }));
  };

  const handlePickStockForItem = (idx, stockId) => {
    const stk = stockItems.find((s) => String(s.id) === String(stockId));
    if (!stk) {
      updateItem(idx, { stock_item_id: '' });
      return;
    }
    updateItem(idx, {
      stock_item_id: String(stk.id),
      item_name: stk.name,
      unit: stk.unit_name || 'Ton',
      unit_price: stk.default_price ? String(stk.default_price) : '',
    });
  };

  const addItem = () => {
    setForm((prev) => {
      const defDate = prev.doc_date || todayISO();
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            stock_item_id: '',
            item_date_start: defDate,
            item_date_end: '',
            item_date: formatItemPeriod(defDate, ''),
            item_name: '',
            qty: '',
            unit: 'Ton',
            unit_price: '',
            description: '',
          },
        ],
      };
    });
  };

  const removeItem = (idx) => {
    if (form.items.length <= 1) return;
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  // Weighing records management
  const addWeighRow = () => {
    setForm((prev) => {
      const last = prev.weighing_records[prev.weighing_records.length - 1];
      const firstItem = prev.items[0];
      return {
        ...prev,
        weighing_records: [
          ...prev.weighing_records,
          {
            tanggal: toISODate(last?.tanggal) || prev.doc_date || todayISO(),
            jenis_barang: last?.jenis_barang || firstItem?.item_name || '',
            no_record: '',
            no_pol: last?.no_pol || '',
            netto: '',
            unit: last?.unit || firstItem?.unit || 'Ton',
            price: last?.price || (firstItem?.unit_price ? String(firstItem.unit_price) : ''),
          },
        ],
      };
    });
  };

  const updateWeighRow = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      weighing_records: prev.weighing_records.map((w, i) => (i === idx ? { ...w, ...patch } : w)),
    }));
  };

  const removeWeighRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      weighing_records: prev.weighing_records.filter((_, i) => i !== idx),
    }));
  };

  const applyPasteWeighing = () => {
    const parsed = parseWeighingPaste(pasteWeighText);
    if (parsed.length === 0) {
      notifyAlert('error', 'Tidak ada baris Data Penimbangan valid yang terbaca.', 'Tempel Data Timbangan');
      return;
    }
    setForm((prev) => ({
      ...prev,
      weighing_records: [...prev.weighing_records, ...parsed],
    }));
    setPasteWeighText('');
    setShowPasteWeighing(false);
    notifyAlert('success', `${parsed.length} baris Data Penimbangan berhasil ditambahkan!`, 'Data Penimbangan');
  };

  const syncWeighingToInvoiceItems = () => {
    if (form.weighing_records.length === 0) {
      notifyAlert('error', 'Tambahkan minimal 1 baris Data Penimbangan terlebih dahulu.', 'Rekap Timbangan');
      return;
    }
    const groups = new Map();
    for (const w of form.weighing_records) {
      const name = (w.jenis_barang || '').trim();
      const netto = parseNumID(w.netto);
      const price = parseNumID(w.price);
      const unit = (w.unit || 'Ton').trim();
      if (!name || netto <= 0) continue;
      const key = `${name.toUpperCase()}__${unit.toUpperCase()}__${price}`;
      if (!groups.has(key)) {
        groups.set(key, {
          name,
          unit,
          price,
          totalQty: 0,
          dates: [],
        });
      }
      const g = groups.get(key);
      g.totalQty += netto;
      const iso = toISODate(w.tanggal);
      if (iso) g.dates.push(iso);
    }

    if (groups.size === 0) {
      notifyAlert('error', 'Isi Jenis Barang dan Netto (> 0) pada Data Penimbangan.', 'Rekap Timbangan');
      return;
    }

    const nextItems = Array.from(groups.values()).map((g) => {
      const sorted = [...g.dates].sort();
      const firstDate = sorted[0] || '';
      const lastDate = sorted.length > 1 ? sorted[sorted.length - 1] : '';
      const endDate = lastDate && lastDate !== firstDate ? lastDate : '';
      return {
        stock_item_id: '',
        item_date_start: firstDate,
        item_date_end: endDate,
        item_date: formatItemPeriod(firstDate, endDate),
        item_name: g.name,
        qty: String(Number(g.totalQty.toFixed(2))),
        unit: g.unit,
        unit_price: g.price ? String(g.price) : '',
        description: '',
      };
    });

    setForm((prev) => ({ ...prev, items: nextItems }));
    notifyAlert(
      'success',
      `Berhasil merekap ${form.weighing_records.length} baris penimbangan ke ${nextItems.length} baris item Invoice!`,
      'Rekap Otomatis'
    );
  };

  // Live totals
  const computedSubtotal =
    form.doc_type === 'KWITANSI' && !form.items.some((i) => i.item_name.trim())
      ? Number(form.subtotal || 0)
      : form.items.reduce((s, it) => s + Math.round(parseNumID(it.qty) * parseNumID(it.unit_price)), 0);
  const afterDisc = Math.max(0, computedSubtotal - Number(form.discount || 0));
  const taxAmt = Math.round(afterDisc * (Number(form.tax_percent || 0) / 100));
  const computedTotal = Math.max(0, afterDisc + taxAmt - Number(form.dp1 || 0) - Number(form.dp2 || 0));

  const weighTotalNetto = form.weighing_records.reduce((s, w) => s + parseNumID(w.netto), 0);
  const weighTotalSub = form.weighing_records.reduce(
    (s, w) => s + Math.round(parseNumID(w.netto) * parseNumID(w.price)),
    0
  );

  const saveDocument = async (e) => {
    e.preventDefault();
    if (!form.recipient_name.trim()) {
      notifyAlert('error', 'Nama penerima / pelanggan wajib diisi.', 'Validasi Dokumen');
      return;
    }
    if (computedSubtotal <= 0 && form.doc_type !== 'KWITANSI') {
      notifyAlert('error', 'Isi minimal satu item dengan Qtt dan Price > 0.', 'Validasi Dokumen');
      return;
    }
    if (form.doc_type === 'KWITANSI' && !form.purpose.trim()) {
      notifyAlert('error', 'Keterangan "Untuk pembayaran" pada Kwitansi wajib diisi.', 'Validasi Kwitansi');
      return;
    }

    const cleanItems = form.items
      .filter((i) => i.item_name.trim() !== '')
      .map((i) => ({
        stock_item_id: i.stock_item_id ? Number(i.stock_item_id) : null,
        item_date: (i.item_date || '').trim(),
        item_name: i.item_name.trim(),
        qty: parseNumID(i.qty) || 1,
        unit: i.unit || 'Ton',
        unit_price: parseNumID(i.unit_price),
        description: i.description || '',
      }));

    const cleanWeighing = form.weighing_records
      .filter((w) => w.jenis_barang.trim() || w.no_record.trim() || parseNumID(w.netto) > 0)
      .map((w) => {
        const netto = parseNumID(w.netto);
        const price = parseNumID(w.price);
        return {
          tanggal: (w.tanggal || '').trim(),
          jenis_barang: (w.jenis_barang || '').trim(),
          no_record: (w.no_record || '').trim(),
          no_pol: (w.no_pol || '').trim().toUpperCase(),
          netto,
          unit: (w.unit || 'Ton').trim(),
          price,
          sub_total: Math.round(netto * price),
        };
      });

    const lockedSeller = directorName || cleanPersonName(form.seller_name);

    const payload = {
      ...form,
      doc_number: editingId ? (form.doc_number || '').trim() : '',
      seller_name: lockedSeller,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      subtotal: computedSubtotal,
      dp1: Number(form.dp1 || 0),
      dp2: Number(form.dp2 || 0),
      discount: Number(form.discount || 0),
      tax_percent: Number(form.tax_percent || 0),
      items: cleanItems,
      weighing_records: cleanWeighing,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/documents/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Dokumen Diperbarui',
        });
      } else {
        await apiFetch('/api/documents', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: `${form.doc_type} Dibuat`,
        });
      }
      setShowForm(false);
      await loadAll();
    } catch {
      // handled
    }
  };

  const markPaid = async (doc) => {
    const autoAcc = confirm(
      `Tandai ${doc.doc_type} ${doc.doc_number} sebagai LUNAS dan catat otomatis sebagai Pemasukan di Akuntansi?`
    );
    try {
      await apiFetch(`/api/documents/${doc.id}/mark-paid`, {
        method: 'POST',
        body: { record_accounting: autoAcc },
        notifySuccess: true,
        successTitle: 'Pembayaran Lunas',
      });
      await loadAll();
    } catch {
      // handled
    }
  };

  const deleteDoc = async (doc) => {
    if (!confirm(`Hapus ${doc.doc_type} ${doc.doc_number}?`)) return;
    try {
      await apiFetch(`/api/documents/${doc.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Dokumen Dihapus',
      });
      if (previewDoc?.id === doc.id) setPreviewDoc(null);
      await loadAll();
    } catch {
      // handled
    }
  };

  return (
    <ProtectedPage menuId="documents">
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-primary">Menu Penjualan</div>
            <h1 className="text-2xl font-extrabold tracking-tight">{typeMeta.title}</h1>
            <p className="text-sm text-muted-foreground">{typeMeta.desc}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={typeMeta.buttonVariant} size="sm" onClick={() => openNew(activeDocType)}>
              <Plus className="h-4 w-4" />
              {typeMeta.createLabel}
            </Button>
          </div>
        </div>

        {/* Filter Periode Tanggal */}
        <Card className="no-print">
          <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground mr-1">
                <Calendar className="h-4 w-4 text-primary" />
                Periode Tanggal:
              </div>
              <Input
                type="date"
                className="w-40 h-9"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Dari Tanggal"
              />
              <span className="text-xs font-semibold text-muted-foreground">s/d</span>
              <Input
                type="date"
                className="w-40 h-9"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Hingga Tanggal"
              />
              <Button
                size="sm"
                variant="outline"
                className="h-9 text-xs"
                onClick={() => {
                  const d = todayISO();
                  setStartDate(d);
                  setEndDate(d);
                }}
              >
                Hari Ini
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-9 text-xs"
                onClick={() => {
                  const now = new Date();
                  const y = now.getFullYear();
                  const m = String(now.getMonth() + 1).padStart(2, '0');
                  const lastDay = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, '0');
                  setStartDate(`${y}-${m}-01`);
                  setEndDate(`${y}-${m}-${lastDay}`);
                }}
              >
                Bulan Ini
              </Button>
              {(startDate || endDate) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-9 text-xs text-muted-foreground"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  Semua
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Badge variant="outline" className="font-semibold">
                {documents.length} {typeMeta.badge}
              </Badge>
              <Badge variant="secondary" className="font-bold tabular-nums">
                Total: {formatRupiah(filteredTotalAmount)}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="no-print">
          <CardContent className="p-4 space-y-4">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder={`Cari nomor ${typeMeta.badge.toLowerCase()}, penerima...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor &amp; Tanggal</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Penerima &amp; Lampiran</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Grand Total</TableHead>
                  <TableHead className="text-center">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      {typeMeta.emptyText}
                    </TableCell>
                  </TableRow>
                ) : (
                  documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <div className="font-bold font-mono text-xs">{doc.doc_number}</div>
                        <div className="text-xs text-muted-foreground">{formatDateID(doc.doc_date)}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            doc.doc_type === 'INVOICE'
                              ? 'info'
                              : doc.doc_type === 'KWITANSI'
                              ? 'success'
                              : 'warning'
                          }
                        >
                          {doc.doc_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold">{doc.recipient_name}</div>
                        <div className="flex flex-wrap gap-2 mt-0.5">
                          {doc.weighing_records?.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                              <Scale className="h-3 w-3" />
                              {doc.weighing_records.length} Data Penimbangan
                            </span>
                          )}
                          {doc.items?.some((x) => x.stock_item_id) && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              Terhubung ke Stok
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            doc.status === 'LUNAS'
                              ? 'success'
                              : doc.status === 'BATAL'
                              ? 'destructive'
                              : 'secondary'
                          }
                        >
                          {doc.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                        {formatRupiah(doc.total)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="inline-flex flex-wrap justify-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              loadSettings();
                              setPreviewDoc(doc);
                            }}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Pratinjau / PDF
                          </Button>
                          {doc.status !== 'LUNAS' && (
                            <Button size="sm" variant="success" onClick={() => markPaid(doc)}>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Lunas
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" onClick={() => openEdit(doc)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => deleteDoc(doc)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

      </div>

      {/* Modal Pop Up Pratinjau / PDF Dokumen */}
      <Dialog
        open={Boolean(previewDoc)}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
      >
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-white text-slate-700 p-0 gap-0 border-slate-200">
          {previewDoc && (
            <>
              {/* Sticky Popup Preview Action Bar */}
              <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm px-6 py-3.5 pr-14">
                <DialogHeader className="space-y-0.5 pr-0">
                  <DialogTitle className="text-sm font-bold text-[#1b365d]">
                    Pratinjau {previewDoc.doc_type} &middot;{' '}
                    <span className="font-mono">{previewDoc.doc_number}</span>
                  </DialogTitle>
                  <DialogDescription className="text-[11px] text-slate-500">
                    {previewDoc.recipient_name} &middot; {formatDateID(previewDoc.doc_date)}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => printInvoicePDF(previewDoc, companySettings, directorName)}>
                    <Printer className="h-4 w-4" />
                    Cetak / Simpan PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPreviewDoc(null)}>
                    Tutup
                  </Button>
                </div>
              </div>

              {/* Paper Surface */}
              <div className="p-6 sm:p-10 space-y-5">
              {/* Letterhead */}
              <div className="flex flex-wrap items-start justify-between gap-6 border-b-[1.5px] border-[#1b365d] pb-6">
                <div className="flex items-center gap-4 max-w-xl">
                  <img
                    src="/images/company-logo.png"
                    alt={companySettings.company_name || 'Logo Perusahaan'}
                    className="h-20 sm:h-24 w-auto max-w-[210px] shrink-0 object-contain"
                  />
                  <div>
                    <h2 className="text-base font-bold uppercase tracking-wide text-[#1b365d] leading-snug">
                      {companySettings.company_name || '-'}
                    </h2>
                    {companySettings.tagline && (
                      <div className="text-[11px] text-teal-700 mt-0.5">{companySettings.tagline}</div>
                    )}
                    <p className="mt-1.5 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                      {companySettings.address || '-'}
                    </p>
                    {(companySettings.phone || companySettings.email) && (
                      <p className="text-xs text-slate-600">
                        {companySettings.phone ? `Telp. ${companySettings.phone}` : ''}
                        {companySettings.phone && companySettings.email ? '  ·  ' : ''}
                        {companySettings.email || ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-2xl font-light uppercase tracking-[0.22em] text-[#1b365d] leading-none">
                    {previewDoc.doc_type}
                  </div>
                  <div className="mt-3 space-y-1 text-xs">
                    <div className="flex sm:justify-end gap-3">
                      <span className="text-slate-500">No. Dokumen</span>
                      <span className="font-mono font-semibold text-slate-800">{previewDoc.doc_number}</span>
                    </div>
                    <div className="flex sm:justify-end gap-3">
                      <span className="text-slate-500">Tanggal</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {fmtShortDate(previewDoc.doc_date)}
                      </span>
                    </div>
                    {previewDoc.due_date && (
                      <div className="flex sm:justify-end gap-3">
                        <span className="text-slate-500">Jatuh Tempo</span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {fmtShortDate(previewDoc.due_date)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Billing Band — Directly on paper, no rounded boxes */}
              <div className="flex flex-wrap items-start justify-between gap-6">
                <div className="max-w-md space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700">
                    Kepada Yth.
                  </div>
                  <div className="text-sm font-bold uppercase text-slate-800">{previewDoc.recipient_name}</div>
                  {previewDoc.purchaser_name && (
                    <div className="text-xs text-slate-600">Up. {previewDoc.purchaser_name}</div>
                  )}
                  {previewDoc.recipient_address && (
                    <div className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                      {previewDoc.recipient_address}
                    </div>
                  )}
                  {previewDoc.recipient_phone && (
                    <div className="text-xs text-slate-600">Telp. {previewDoc.recipient_phone}</div>
                  )}
                </div>

                <div className="sm:border-l sm:border-slate-300 sm:pl-6 text-left sm:text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700">
                    Total Tagihan
                  </div>
                  <div className="mt-1 text-xl font-bold text-teal-700 tabular-nums tracking-tight">
                    {formatRupiah(previewDoc.total)}
                  </div>
                  {previewDoc.status && (
                    <div className="mt-1 inline-block border-b-2 border-teal-600 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1b365d]">
                      {previewDoc.status}
                    </div>
                  )}
                </div>
              </div>

              {/* Kwitansi Statement or Editorial Item Table */}
              {previewDoc.doc_type === 'KWITANSI' ? (
                <div className="border-y-[1.5px] border-[#1b365d] bg-slate-50/70 py-4 px-2 space-y-2 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                    <span className="sm:col-span-3 text-slate-500">Telah diterima dari</span>
                    <span className="sm:col-span-9 font-semibold text-slate-800">: {previewDoc.recipient_name}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                    <span className="sm:col-span-3 text-slate-500">Uang sejumlah</span>
                    <span className="sm:col-span-9 font-semibold italic text-teal-700">
                      : {terbilang(previewDoc.total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                    <span className="sm:col-span-3 text-slate-500">Untuk pembayaran</span>
                    <span className="sm:col-span-9 font-semibold text-slate-800">: {previewDoc.purpose || '-'}</span>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-t-[1.5px] border-b border-[#1b365d] bg-slate-100/90 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#1b365d]">
                        <th className="py-2.5 px-2 text-left">Periode / Tgl</th>
                        <th className="py-2.5 px-2 text-left">Uraian / Description</th>
                        <th className="py-2.5 px-2 text-right">Qtt</th>
                        <th className="py-2.5 px-2 text-center">Unit</th>
                        <th className="py-2.5 px-2 text-right">Harga Satuan</th>
                        <th className="py-2.5 px-2 text-right">Sub Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(previewDoc.items || []).map((it, i) => (
                        <tr key={i}>
                          <td className="py-3 px-2 text-slate-500 whitespace-nowrap">
                            {it.item_date || fmtShortDate(previewDoc.doc_date)}
                          </td>
                          <td className="py-3 px-2 font-semibold text-slate-800">
                            <div>{it.item_name}</div>
                            {it.description && (
                              <div className="text-[11px] font-normal text-slate-500 mt-0.5">{it.description}</div>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right font-medium tabular-nums text-slate-700">
                            {formatNumberID(it.qty)}
                          </td>
                          <td className="py-3 px-2 text-center text-slate-500">{it.unit}</td>
                          <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap text-slate-700">
                            {formatRupiah(it.unit_price)}
                          </td>
                          <td className="py-3 px-2 text-right font-bold tabular-nums whitespace-nowrap text-slate-800">
                            {formatRupiah(it.total_price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Bottom Summary & Payment Split */}
              <div className="grid grid-cols-1 gap-8 md:grid-cols-12 items-start pt-1">
                <div className="md:col-span-7 space-y-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700 mb-2">
                      Informasi Pembayaran
                    </div>
                    <div className="border-l-[2.5px] border-teal-600 pl-3.5 space-y-0.5 text-xs">
                      <div className="text-slate-600">Transfer ke {companySettings.bank_name || '-'}</div>
                      <div className="font-mono text-sm font-bold tracking-wider text-[#1b365d]">
                        {companySettings.bank_account || '-'}
                      </div>
                      <div className="font-semibold uppercase text-slate-800">
                        a.n. {companySettings.bank_holder || companySettings.company_name || '-'}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] italic text-teal-700 leading-relaxed">
                    Terbilang: {terbilang(previewDoc.total)}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {previewDoc.notes || 'Terima kasih atas kepercayaan dan kerja sama Anda.'}
                  </p>
                </div>

                <div className="md:col-span-5 text-xs">
                  <table className="w-full border-collapse">
                    <tbody>
                      {previewDoc.doc_type !== 'KWITANSI' && (
                        <>
                          <tr className="border-b border-slate-100">
                            <td className="py-1.5 px-1 text-slate-600">Subtotal</td>
                            <td className="py-1.5 px-1 text-slate-400 w-7">Rp</td>
                            <td className="py-1.5 px-1 text-right font-semibold tabular-nums text-slate-800">
                              {new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.subtotal || 0))}
                            </td>
                          </tr>
                          <tr className="border-b border-slate-100">
                            <td className="py-1.5 px-1 text-slate-600">DP 1</td>
                            <td className="py-1.5 px-1 text-slate-400">Rp</td>
                            <td className="py-1.5 px-1 text-right tabular-nums text-slate-800">
                              {previewDoc.dp1 > 0
                                ? `(${new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.dp1))})`
                                : '-'}
                            </td>
                          </tr>
                          <tr className="border-b border-slate-100">
                            <td className="py-1.5 px-1 text-slate-600">DP 2</td>
                            <td className="py-1.5 px-1 text-slate-400">Rp</td>
                            <td className="py-1.5 px-1 text-right tabular-nums text-slate-800">
                              {previewDoc.dp2 > 0
                                ? `(${new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.dp2))})`
                                : '-'}
                            </td>
                          </tr>
                          <tr className="border-b border-slate-100">
                            <td className={`py-1.5 px-1 ${previewDoc.discount > 0 ? 'text-rose-700' : 'text-slate-600'}`}>
                              Disc / Retur
                            </td>
                            <td className="py-1.5 px-1 text-slate-400">Rp</td>
                            <td
                              className={`py-1.5 px-1 text-right tabular-nums ${
                                previewDoc.discount > 0 ? 'font-semibold text-rose-700' : 'text-slate-400'
                              }`}
                            >
                              {previewDoc.discount > 0
                                ? `(${new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.discount))})`
                                : '-'}
                            </td>
                          </tr>
                          {previewDoc.tax_percent > 0 && (
                            <tr className="border-b border-slate-100">
                              <td className="py-1.5 px-1 text-slate-600">PPN ({previewDoc.tax_percent}%)</td>
                              <td className="py-1.5 px-1 text-slate-400">Rp</td>
                              <td className="py-1.5 px-1 text-right font-semibold tabular-nums text-slate-800">
                                {new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.tax_amount || 0))}
                              </td>
                            </tr>
                          )}
                        </>
                      )}
                      <tr className="border-y-[1.5px] border-[#1b365d] bg-[#eef4fb] text-sm">
                        <td className="py-2.5 px-1 font-bold text-[#1b365d]">Grand Total</td>
                        <td className="py-2.5 px-1 font-bold text-[#1b365d]">Rp</td>
                        <td className="py-2.5 px-1 text-right font-bold tabular-nums text-teal-700">
                          {new Intl.NumberFormat('id-ID').format(Math.round(previewDoc.total || 0))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Lampiran Data Penimbangan Preview — langsung di bawah Grand Total */}
              {previewDoc.weighing_records?.length > 0 && (
                <div className="pt-5 mt-1 border-t border-dashed border-slate-300 space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b-[1.5px] border-[#1b365d] pb-3">
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-[#1b365d]">
                        Data Penimbangan
                      </h3>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Lampiran {previewDoc.doc_type} No. {previewDoc.doc_number} &middot;{' '}
                        {previewDoc.weighing_records.length} Record Timbangan
                      </div>
                    </div>
                    <div className="text-right text-[11px]">
                      <div className="font-bold text-[#1b365d]">{companySettings.company_name || '-'}</div>
                      <div className="text-slate-500">Tanggal {fmtShortDate(previewDoc.doc_date)}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 border-b border-slate-200 pb-4 text-xs">
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700">
                        Purchaser
                      </div>
                      {previewDoc.purchaser_name && (
                        <div className="font-semibold text-slate-800">{previewDoc.purchaser_name}</div>
                      )}
                      <div className="font-bold uppercase text-[#1b365d]">{previewDoc.recipient_name}</div>
                      {previewDoc.recipient_address && (
                        <div className="text-slate-600">{previewDoc.recipient_address}</div>
                      )}
                    </div>
                    <div className="sm:border-l sm:border-slate-300 sm:pl-6 space-y-0.5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700">Seller</div>
                      <div className="font-semibold text-slate-800">
                        {directorName || cleanPersonName(previewDoc.seller_name) || cleanPersonName(previewDoc.signed_by) || '-'}
                      </div>
                      <div className="font-bold uppercase text-[#1b365d]">{companySettings.company_name || '-'}</div>
                      <div className="text-slate-600">{companySettings.city || companySettings.address || ''}</div>
                    </div>
                  </div>

                  <div className="max-h-72 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#1b365d]">
                        <tr className="border-t-[1.5px] border-b border-[#1b365d]">
                          <th className="px-2 py-2 text-center">No</th>
                          <th className="px-2 py-2 text-left">Tanggal</th>
                          <th className="px-2 py-2 text-left">Jenis Barang</th>
                          <th className="px-2 py-2 text-center">No Record</th>
                          <th className="px-2 py-2 text-center">No Pol</th>
                          <th className="px-2 py-2 text-right">Netto</th>
                          <th className="px-2 py-2 text-center">Unit</th>
                          <th className="px-2 py-2 text-right">Price</th>
                          <th className="px-2 py-2 text-right">Sub Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {previewDoc.weighing_records.map((w, idx) => (
                          <tr key={idx} className="even:bg-slate-50/80">
                            <td className="px-2 py-1.5 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                            <td className="px-2 py-1.5 text-slate-600 tabular-nums whitespace-nowrap">
                              {fmtShortDate(w.tanggal)}
                            </td>
                            <td className="px-2 py-1.5 font-medium text-slate-800">{w.jenis_barang}</td>
                            <td className="px-2 py-1.5 text-center font-mono text-slate-600">{w.no_record}</td>
                            <td className="px-2 py-1.5 text-center font-mono font-semibold text-[#1b365d] whitespace-nowrap">
                              {w.no_pol}
                            </td>
                            <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-800">
                              {formatNumberID(w.netto)}
                            </td>
                            <td className="px-2 py-1.5 text-center text-slate-500">{w.unit || 'Ton'}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap text-slate-700">
                              {formatRupiah(w.price)}
                            </td>
                            <td className="px-2 py-1.5 text-right font-bold tabular-nums whitespace-nowrap text-slate-800">
                              {formatRupiah(w.sub_total || Math.round(Number(w.netto || 0) * Number(w.price || 0)))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Signature — selalu di paling bawah (di bawah Data Penimbangan) */}
              <div className="flex justify-end pt-4">
                <div className="text-center text-xs w-52">
                  <div className="text-slate-500">
                    {companySettings.city ? `${companySettings.city}, ` : ''}
                    {formatDateID(previewDoc.doc_date)}
                  </div>
                  <div className="font-semibold text-[#1b365d] mt-0.5">Hormat kami,</div>
                  <div className="mt-14 border-t border-[#1b365d] pt-1.5 font-bold uppercase tracking-wide text-[#1b365d]">
                    {previewDoc.signed_by || directorName || cleanPersonName(previewDoc.seller_name)}
                  </div>
                  {previewDoc.signed_title && <div className="text-[11px] text-teal-700">{previewDoc.signed_title}</div>}
                </div>
              </div>
            </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Create / Edit Document */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? `Edit ${form.doc_type}` : `Buat ${form.doc_type} Baru`}</DialogTitle>
            <DialogDescription>
              Input lengkap sesuai format Invoice &amp; Lampiran Data Penimbangan {companySettings.company_name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveDocument} className="space-y-4">
            {/* Row 1: Doc Number, Date, Due Date, Contact */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label>No. {form.doc_type} (Otomatis)</Label>
                <Input
                  readOnly
                  disabled
                  className="font-mono bg-muted/60 text-muted-foreground cursor-not-allowed"
                  value={editingId ? form.doc_number : 'Otomatis dibuat sistem'}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date / Tanggal *</Label>
                <Input
                  type="date"
                  value={form.doc_date}
                  onChange={(e) => setForm({ ...form, doc_date: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jatuh Tempo (Opsional)</Label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Pilih Data Customer</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.contact_id}
                  onChange={(e) => pickContact(e.target.value)}
                >
                  <option value="">-- Isi Manual --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Kepada Yth (Purchaser) & Seller */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Kepada Yth / Perusahaan *</Label>
                <Input
                  placeholder="Contoh: PT. DUTA BANGSA MANDIRI"
                  value={form.recipient_name}
                  onChange={(e) => setForm({ ...form, recipient_name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nama PIC / Purchaser</Label>
                <Input
                  placeholder="Contoh: GHEA ALFA DEWANGGA"
                  value={form.purchaser_name}
                  onChange={(e) => setForm({ ...form, purchaser_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Telepon Penerima</Label>
                <Input
                  placeholder="08xx-xxxx-xxxx"
                  value={form.recipient_phone}
                  onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Alamat Penerima (Kepada Yth)</Label>
              <Input
                placeholder="Contoh: PASREPAN-PASURUAN, JAWA TIMUR"
                value={form.recipient_address}
                onChange={(e) => setForm({ ...form, recipient_address: e.target.value })}
              />
            </div>

            {form.doc_type === 'KWITANSI' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Untuk Pembayaran *</Label>
                  <Input
                    placeholder="Contoh: Pembayaran Split 1-2 sebanyak 20 Ton"
                    value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nominal Kwitansi (Rp)</Label>
                  <Input
                    type="number"
                    className="tabular-nums font-bold"
                    value={form.subtotal}
                    onChange={(e) => setForm({ ...form, subtotal: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Main Invoice Items Section (Tgl | Description | Qtt | Unit | Price | Sub Total) */}
            {form.doc_type !== 'KWITANSI' && (
              <div className="rounded-xl border bg-muted/20 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Label className="text-sm font-extrabold text-foreground">
                      Rincian Item {form.doc_type} (Tgl, Description, Qtt, Unit, Price)
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Bisa diisi manual atau direkap otomatis dari Lampiran Data Penimbangan di bawah.
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Baris Item
                  </Button>
                </div>

                {form.items.map((it, idx) => {
                  const rowSub = Math.round(parseNumID(it.qty) * parseNumID(it.unit_price));
                  return (
                    <div key={idx} className="rounded-xl border bg-card p-3 space-y-2.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[10px]">Periode Mulai</Label>
                          <Input
                            type="date"
                            className="h-9 text-xs"
                            value={it.item_date_start || ''}
                            onChange={(e) => updateItem(idx, { item_date_start: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[10px]">Periode Sampai (Opsional)</Label>
                          <Input
                            type="date"
                            className="h-9 text-xs"
                            min={it.item_date_start || undefined}
                            value={it.item_date_end || ''}
                            onChange={(e) => updateItem(idx, { item_date_end: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-5 space-y-1">
                          <Label className="text-[10px]">Ambil dari Stok (Opsional)</Label>
                          <select
                            className="flex h-9 w-full rounded-lg border border-input bg-background px-2 text-xs"
                            value={it.stock_item_id || ''}
                            onChange={(e) => handlePickStockForItem(idx, e.target.value)}
                          >
                            <option value="">-- Manual --</option>
                            {stockItems.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.current_stock} {s.unit_name})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-1 flex items-center justify-end">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-9 w-9 text-destructive"
                            onClick={() => removeItem(idx)}
                            title="Hapus baris"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                        <div className="sm:col-span-5 space-y-1">
                          <Label className="text-[10px]">Description / Barang *</Label>
                          <Input
                            className="h-9 text-xs font-semibold"
                            placeholder="SPLIT 1 - 2"
                            value={it.item_name}
                            onChange={(e) => updateItem(idx, { item_name: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[10px]">Qtt</Label>
                          <Input
                            className="h-9 text-xs tabular-nums"
                            placeholder="726,58"
                            value={it.qty}
                            onChange={(e) => updateItem(idx, { qty: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[10px]">Unit</Label>
                          <Input
                            className="h-9 text-xs"
                            placeholder="Ton"
                            value={it.unit}
                            onChange={(e) => updateItem(idx, { unit: e.target.value })}
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[10px]">Price (Rp)</Label>
                          <Input
                            type="number"
                            step="any"
                            className="h-9 text-xs tabular-nums"
                            placeholder="140000"
                            value={it.unit_price}
                            onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]">
                        <span className="text-muted-foreground">
                          Tampilan Periode:{' '}
                          <strong className="text-foreground">{it.item_date || '-'}</strong>
                        </span>
                        <span className="font-bold text-primary tabular-nums">
                          Sub Total: {formatRupiah(rowSub)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* DATA PENIMBANGAN Attachment Section (for INVOICE) */}
            {form.doc_type === 'INVOICE' && (
              <div className="rounded-xl border border-blue-500/30 bg-blue-500/[0.03] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Label className="text-sm font-extrabold flex items-center gap-1.5 text-blue-900 dark:text-blue-300">
                      <Scale className="h-4 w-4" />
                      Lampiran DATA PENIMBANGAN ({form.weighing_records.length} Baris)
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Otomatis dicetak di halaman ke-2+ PDF Invoice (Tanggal, Jenis Barang, No Record, No Pol, Netto, Price, Sub Total).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowPasteWeighing((v) => !v)}
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      Tempel Cepat
                    </Button>
                    {form.weighing_records.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                        onClick={syncWeighingToInvoiceItems}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Rekap ke Item Invoice
                      </Button>
                    )}
                    <Button type="button" size="sm" onClick={addWeighRow}>
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Baris Timbangan
                    </Button>
                  </div>
                </div>

                {showPasteWeighing && (
                  <div className="rounded-xl border bg-card p-3 space-y-2">
                    <div className="text-xs font-semibold">
                      Tempel langsung daftar penimbangan (kolom: No, Tanggal, Jenis Barang, No Record, No Pol, Netto, Unit, Price):
                    </div>
                    <textarea
                      rows={5}
                      className="w-full rounded-lg border border-input bg-background p-2.5 font-mono text-xs"
                      placeholder={'1\t12-Nov-26\tSPLIT 1 - 2\t10554\tP 8715 GJ\t13,73\tTon\t140000'}
                      value={pasteWeighText}
                      onChange={(e) => setPasteWeighText(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => setShowPasteWeighing(false)}>
                        Tutup
                      </Button>
                      <Button type="button" size="sm" onClick={applyPasteWeighing}>
                        Tambahkan ke Tabel Timbangan
                      </Button>
                    </div>
                  </div>
                )}

                {form.weighing_records.length > 0 && (
                  <div className="max-h-64 overflow-auto rounded-lg border bg-card">
                    <datalist id="invoice-plate-list">
                      {fleetVehicles
                        .filter((v) => v.plate_number)
                        .map((v) => (
                          <option key={v.id} value={v.plate_number}>
                            {v.name}
                          </option>
                        ))}
                    </datalist>
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-muted/90 text-[10px] font-bold uppercase">
                        <tr>
                          <th className="px-2 py-2 text-center w-8">No</th>
                          <th className="px-2 py-2 text-left">Tanggal</th>
                          <th className="px-2 py-2 text-left">Jenis Barang</th>
                          <th className="px-2 py-2 text-left">No Record</th>
                          <th className="px-2 py-2 text-left">No Pol</th>
                          <th className="px-2 py-2 text-right">Netto</th>
                          <th className="px-2 py-2 text-center w-16">Unit</th>
                          <th className="px-2 py-2 text-right">Price</th>
                          <th className="px-2 py-2 text-right">Sub Total</th>
                          <th className="px-1 py-2 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {form.weighing_records.map((w, idx) => {
                          const sub = Math.round(parseNumID(w.netto) * parseNumID(w.price));
                          return (
                            <tr key={idx}>
                              <td className="px-2 py-1 text-center font-mono text-muted-foreground">{idx + 1}</td>
                              <td className="px-1 py-1">
                                <Input
                                  type="date"
                                  className="h-8 text-xs min-w-[132px]"
                                  value={toISODate(w.tanggal) || ''}
                                  onChange={(e) => updateWeighRow(idx, { tanggal: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  className="h-8 text-xs min-w-[100px]"
                                  placeholder="SPLIT 1 - 2"
                                  value={w.jenis_barang}
                                  onChange={(e) => updateWeighRow(idx, { jenis_barang: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  className="h-8 text-xs font-mono min-w-[74px]"
                                  placeholder="10554"
                                  value={w.no_record}
                                  onChange={(e) => updateWeighRow(idx, { no_record: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  list="invoice-plate-list"
                                  className="h-8 text-xs font-mono uppercase min-w-[92px]"
                                  placeholder="P 8715 GJ"
                                  value={w.no_pol}
                                  onChange={(e) => updateWeighRow(idx, { no_pol: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  className="h-8 text-xs text-right tabular-nums min-w-[68px]"
                                  placeholder="13,73"
                                  value={w.netto}
                                  onChange={(e) => updateWeighRow(idx, { netto: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  className="h-8 text-xs text-center w-14"
                                  value={w.unit}
                                  onChange={(e) => updateWeighRow(idx, { unit: e.target.value })}
                                />
                              </td>
                              <td className="px-1 py-1">
                                <Input
                                  type="number"
                                  className="h-8 text-xs text-right tabular-nums min-w-[82px]"
                                  placeholder="140000"
                                  value={w.price}
                                  onChange={(e) => updateWeighRow(idx, { price: e.target.value })}
                                />
                              </td>
                              <td className="px-2 py-1 text-right font-bold tabular-nums whitespace-nowrap">
                                {formatRupiah(sub)}
                              </td>
                              <td className="px-1 py-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => removeWeighRow(idx)}
                                  className="text-destructive hover:opacity-75 p-1"
                                  title="Hapus baris"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="flex flex-wrap items-center justify-between border-t bg-muted/40 px-3 py-2 text-xs font-bold tabular-nums">
                      <span>
                        Total Penimbangan: {form.weighing_records.length} record &bull; Total Netto:{' '}
                        <span className="text-primary">{formatNumberID(weighTotalNetto)}</span>
                      </span>
                      <span>Total Nilai: {formatRupiah(weighTotalSub)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Totals Row: DP 1, DP 2, Disc/Retur, PPN, Grand Total */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label>DP 1 (Rp)</Label>
                <Input
                  type="number"
                  min="0"
                  className="tabular-nums"
                  value={form.dp1}
                  onChange={(e) => setForm({ ...form, dp1: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>DP 2 (Rp)</Label>
                <Input
                  type="number"
                  min="0"
                  className="tabular-nums"
                  value={form.dp2}
                  onChange={(e) => setForm({ ...form, dp2: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Disc / Retur (Rp)</Label>
                <Input
                  type="number"
                  min="0"
                  className="tabular-nums"
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>PPN (%) Opsional</Label>
                <Input
                  type="number"
                  min="0"
                  className="tabular-nums"
                  value={form.tax_percent}
                  onChange={(e) => setForm({ ...form, tax_percent: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Grand Total</Label>
                <div className="flex h-10 items-center rounded-xl border bg-emerald-500/10 px-3 font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatRupiah(computedTotal)}
                </div>
              </div>
            </div>

            {/* Ringkasan Kop Alamat & Rekening (Otomatis dari Pengaturan Usaha & Akun) */}
            <div className="rounded-xl border bg-muted/30 p-3 text-xs grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Alamat Kantor (Pengaturan Usaha &amp; Akun)
                </div>
                <div className="font-semibold text-foreground">{companySettings.company_name || '-'}</div>
                <div className="text-muted-foreground">{companySettings.address || '-'}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Rekening Pembayaran (Pengaturan Usaha &amp; Akun)
                </div>
                <div className="font-semibold text-foreground">
                  {companySettings.bank_name || '-'} &bull;{' '}
                  <span className="font-mono">{companySettings.bank_account || '-'}</span>
                </div>
                <div className="text-muted-foreground">
                  A.n {companySettings.bank_holder || companySettings.company_name || '-'}
                </div>
              </div>
            </div>

            {/* Seller (Otomatis Terkunci Nama Direktur) & TTD Hormat Kami */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Seller (Data Penimbangan — Otomatis Direktur)</Label>
                <Input
                  readOnly
                  disabled
                  className="bg-muted/60 font-semibold text-foreground cursor-not-allowed opacity-90"
                  value={directorName || cleanPersonName(form.seller_name) || '-'}
                />
              </div>
              <div className="space-y-1.5">
                <Label>TTD Hormat Kami</Label>
                <select
                  className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  value={form.signed_by}
                  onChange={(e) => handleSelectSignedBy(e.target.value)}
                >
                  {structuralMembers.length === 0 && !form.signed_by && (
                    <option value="">-- Belum ada data struktural --</option>
                  )}
                  {form.signed_by && !structuralMembers.some((m) => m.full_name === form.signed_by) && (
                    <option value={form.signed_by}>
                      {form.signed_by}
                      {form.signed_title ? ` (${form.signed_title})` : ''}
                    </option>
                  )}
                  {structuralMembers.map((m) => (
                    <option key={m.id} value={m.full_name}>
                      {m.full_name} ({m.position_title})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Ucapan / Catatan Invoice</Label>
              <Input
                placeholder="TERIMA KASIH semoga tetap menjadi pelanggan kami."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan {form.doc_type}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ProtectedPage>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<AppLoader />}>
      <DocumentsPageContent />
    </Suspense>
  );
}
