<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { companySettings } from '../stores/auth.js';
  import { formatRupiah, formatDateID, todayISO, terbilang } from '../utils/format.js';

  let documents = [];
  let contacts = [];
  let structuralMembers = [];
  let stockItems = [];
  let stockUnits = [];
  let selectedSignerId = '';
  let filterType = '';
  let search = '';

  let showForm = false;
  let editingId = null;
  let previewDoc = null;

  let form = createEmptyForm('INVOICE');

  function getDefaultSigner() {
    return (
      structuralMembers.find((m) => m.position_type === 'DIREKTUR') ||
      structuralMembers[0] ||
      null
    );
  }

  function createEmptyForm(type = 'INVOICE') {
    const signer = getDefaultSigner();
    return {
      doc_type: type,
      doc_number: '',
      doc_date: todayISO(),
      due_date: '',
      contact_id: '',
      recipient_name: '',
      recipient_address: '',
      recipient_phone: '',
      status: 'TERKIRIM',
      subtotal: 0,
      discount: 0,
      tax_percent: type === 'INVOICE' ? 11 : 0,
      payment_method: 'Transfer Bank',
      purpose: '',
      notes: '',
      signed_by: signer ? signer.full_name : $companySettings.leader_name || 'Administrator',
      signed_title: signer ? signer.position_title : $companySettings.leader_title || 'Direktur',
      items: [{ stock_item_id: '', item_name: '', qty: 1, unit: 'pcs', unit_price: 0, description: '' }],
    };
  }

  onMount(loadAll);

  async function loadAll() {
    try {
      const [docsData, contactData, structData, stockData, unitData] = await Promise.all([
        apiFetch(`/api/documents?doc_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
        apiFetch('/api/structural?active_only=1'),
        apiFetch('/api/stock-items'),
        apiFetch('/api/stock-units'),
      ]);
      documents = docsData || [];
      contacts = contactData || [];
      structuralMembers = structData || [];
      stockItems = stockData || [];
      stockUnits = unitData || [];
    } catch {
      // handled
    }
  }

  async function loadDocuments() {
    try {
      documents = (await apiFetch(`/api/documents?doc_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`)) || [];
    } catch {
      // handled
    }
  }

  function openNew(type) {
    editingId = null;
    form = createEmptyForm(type);
    const def = getDefaultSigner();
    selectedSignerId = def ? String(def.id) : '';
    showForm = true;
  }

  function openEdit(doc) {
    editingId = doc.id;
    const matchedSigner = structuralMembers.find((m) => m.full_name === doc.signed_by);
    selectedSignerId = matchedSigner ? String(matchedSigner.id) : '';
    form = {
      doc_type: doc.doc_type,
      doc_number: doc.doc_number,
      doc_date: doc.doc_date,
      due_date: doc.due_date || '',
      contact_id: doc.contact_id || '',
      recipient_name: doc.recipient_name,
      recipient_address: doc.recipient_address || '',
      recipient_phone: doc.recipient_phone || '',
      status: doc.status,
      subtotal: doc.subtotal,
      discount: doc.discount,
      tax_percent: doc.tax_percent,
      payment_method: doc.payment_method || 'Transfer Bank',
      purpose: doc.purpose || '',
      notes: doc.notes || '',
      signed_by: doc.signed_by || '',
      signed_title: doc.signed_title || matchedSigner?.position_title || $companySettings.leader_title || 'Direktur',
      items: doc.items && doc.items.length
        ? doc.items.map((it) => ({ ...it, stock_item_id: it.stock_item_id ? String(it.stock_item_id) : '' }))
        : [{ stock_item_id: '', item_name: '', qty: 1, unit: 'pcs', unit_price: 0, description: '' }],
    };
    showForm = true;
  }

  function pickStockItem(idx) {
    const row = form.items[idx];
    const st = stockItems.find((s) => String(s.id) === String(row.stock_item_id));
    if (st) {
      row.item_name = st.name;
      row.unit = st.unit_name || 'Ton';
      if (st.default_price > 0) row.unit_price = st.default_price;
      form.items = [...form.items];
    }
  }

  function pickSigner() {
    const m = structuralMembers.find((x) => String(x.id) === String(selectedSignerId));
    if (m) {
      form.signed_by = m.full_name;
      form.signed_title = m.position_title;
    }
  }

  function pickContact() {
    const c = contacts.find((x) => String(x.id) === String(form.contact_id));
    if (c) {
      form.recipient_name = c.name;
      form.recipient_address = c.address;
      form.recipient_phone = c.phone;
    }
  }

  function addItem() {
    form.items = [...form.items, { stock_item_id: '', item_name: '', qty: 1, unit: 'pcs', unit_price: 0, description: '' }];
  }

  function removeItem(idx) {
    if (form.items.length <= 1) return;
    form.items = form.items.filter((_, i) => i !== idx);
  }

  $: computedSubtotal =
    form.doc_type === 'KWITANSI' && (!form.items.some((i) => i.item_name.trim()))
      ? Number(form.subtotal || 0)
      : form.items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unit_price || 0), 0);

  $: afterDisc = Math.max(0, computedSubtotal - Number(form.discount || 0));
  $: taxAmt = afterDisc * (Number(form.tax_percent || 0) / 100);
  $: computedTotal = afterDisc + taxAmt;

  async function saveDocument() {
    if (!form.recipient_name.trim()) {
      alerts.error('Nama penerima / pelanggan wajib diisi.', 'Validasi Dokumen');
      return;
    }
    if (computedTotal <= 0) {
      alerts.error('Total nominal dokumen harus lebih besar dari Rp 0.', 'Validasi Dokumen');
      return;
    }
    if (form.doc_type === 'KWITANSI' && !form.purpose.trim()) {
      alerts.error('Keterangan "Untuk pembayaran" pada Kwitansi wajib diisi.', 'Validasi Kwitansi');
      return;
    }

    const cleanItems = form.items
      .filter((i) => i.item_name.trim() !== '')
      .map((i) => ({
        stock_item_id: i.stock_item_id ? Number(i.stock_item_id) : null,
        item_name: i.item_name.trim(),
        qty: Number(i.qty || 1),
        unit: i.unit || 'pcs',
        unit_price: Number(i.unit_price || 0),
        description: i.description || '',
      }));

    const payload = {
      ...form,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      subtotal: computedSubtotal,
      discount: Number(form.discount || 0),
      tax_percent: Number(form.tax_percent || 0),
      items: cleanItems,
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
      showForm = false;
      await loadDocuments();
    } catch {
      // handled
    }
  }

  async function markPaid(doc) {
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
      await loadDocuments();
    } catch {
      // handled
    }
  }

  async function deleteDoc(doc) {
    if (!confirm(`Hapus ${doc.doc_type} ${doc.doc_number}?`)) return;
    try {
      await apiFetch(`/api/documents/${doc.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Dokumen Dihapus',
      });
      await loadDocuments();
    } catch {
      // handled
    }
  }
</script>

<div class="page-header no-print">
  <div>
    <h1 class="page-title">Nota, Invoice &amp; Kwitansi</h1>
    <p class="page-subtitle">Buat tagihan profesional, bukti pembayaran dengan terbilang otomatis, dan cetak PDF.</p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline" on:click={() => openNew('NOTA')}>+ Buat Nota</button>
    <button class="btn btn-primary" on:click={() => openNew('INVOICE')}>+ Buat Invoice</button>
    <button class="btn btn-success" on:click={() => openNew('KWITANSI')}>+ Buat Kwitansi</button>
  </div>
</div>

<div class="tabs no-print">
  <button class="tab-btn" class:active={filterType === ''} on:click={() => { filterType = ''; loadDocuments(); }}>
    Semua Dokumen
  </button>
  <button class="tab-btn" class:active={filterType === 'NOTA'} on:click={() => { filterType = 'NOTA'; loadDocuments(); }}>
    Nota
  </button>
  <button class="tab-btn" class:active={filterType === 'INVOICE'} on:click={() => { filterType = 'INVOICE'; loadDocuments(); }}>
    Invoice
  </button>
  <button class="tab-btn" class:active={filterType === 'KWITANSI'} on:click={() => { filterType = 'KWITANSI'; loadDocuments(); }}>
    Kwitansi
  </button>
</div>

<div class="card no-print">
  <div style="margin-bottom:14px;">
    <input
      class="input"
      style="max-width:320px;"
      type="text"
      placeholder="Cari nomor dokumen, penerima..."
      bind:value={search}
      on:input={loadDocuments}
    />
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nomor &amp; Tanggal</th>
          <th>Jenis</th>
          <th>Penerima</th>
          <th>Status</th>
          <th style="text-align:right;">Total</th>
          <th style="text-align:center;">Aksi</th>
        </tr>
      </thead>
      <tbody>
        {#if documents.length === 0}
          <tr><td colspan="6" style="text-align:center; padding:34px; color:#64748b;">Belum ada Nota, Invoice, atau Kwitansi.</td></tr>
        {:else}
          {#each documents as doc}
            <tr>
              <td>
                <div style="font-weight:800;">{doc.doc_number}</div>
                <div style="font-size:0.75rem; color:#64748b;">{formatDateID(doc.doc_date)}</div>
              </td>
              <td>
                <span class="badge {doc.doc_type === 'INVOICE' ? 'badge-info' : doc.doc_type === 'KWITANSI' ? 'badge-success' : 'badge-warning'}">
                  {doc.doc_type}
                </span>
              </td>
              <td>
                <div style="font-weight:700;">{doc.recipient_name}</div>
                {#if doc.purpose}
                  <div style="font-size:0.75rem; color:#64748b;">{doc.purpose}</div>
                {/if}
              </td>
              <td>
                <span class="badge {doc.status === 'LUNAS' ? 'badge-success' : doc.status === 'BATAL' ? 'badge-danger' : 'badge-neutral'}">
                  {doc.status}
                </span>
              </td>
              <td style="text-align:right; font-weight:800;">{formatRupiah(doc.total)}</td>
              <td style="text-align:center;">
                <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                  <button class="btn btn-outline btn-sm" on:click={() => (previewDoc = doc)}>Cetak / Lihat</button>
                  {#if doc.status !== 'LUNAS'}
                    <button class="btn btn-success btn-sm" on:click={() => markPaid(doc)}>Lunas</button>
                  {/if}
                  <button class="btn btn-outline btn-sm" on:click={() => openEdit(doc)}>Edit</button>
                  <button class="btn btn-danger btn-sm" on:click={() => deleteDoc(doc)}>Hapus</button>
                </div>
              </td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>
</div>

{#if showForm}
  <div class="modal-backdrop no-print">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">{editingId ? `Edit ${form.doc_type}` : `Buat ${form.doc_type} Baru`}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showForm = false)}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveDocument}>
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Jenis Dokumen</label>
            <select class="select" bind:value={form.doc_type} disabled={Boolean(editingId)}>
              <option value="NOTA">NOTA</option>
              <option value="INVOICE">INVOICE</option>
              <option value="KWITANSI">KWITANSI</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tanggal Dokumen</label>
            <input class="input" type="date" bind:value={form.doc_date} />
          </div>
          <div class="form-group">
            <label class="form-label">{form.doc_type === 'INVOICE' ? 'Jatuh Tempo' : 'Status'}</label>
            {#if form.doc_type === 'INVOICE'}
              <input class="input" type="date" bind:value={form.due_date} />
            {:else}
              <select class="select" bind:value={form.status}>
                <option value="DRAFT">DRAFT</option>
                <option value="TERKIRIM">TERKIRIM</option>
                <option value="LUNAS">LUNAS</option>
              </select>
            {/if}
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Pilih dari Data Relasi (Auto-isi)</label>
            <select class="select" bind:value={form.contact_id} on:change={pickContact}>
              <option value="">-- Input Manual --</option>
              {#each contacts as c}
                <option value={c.id}>[{c.category_name}] {c.name}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">{form.doc_type === 'KWITANSI' ? 'Telah Terima Dari' : 'Nama Penerima / Pelanggan'}</label>
            <input class="input" type="text" placeholder="Nama lengkap / perusahaan" bind:value={form.recipient_name} />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Alamat Penerima</label>
            <input class="input" type="text" placeholder="Alamat lengkap" bind:value={form.recipient_address} />
          </div>
          <div class="form-group">
            <label class="form-label">No. Telepon</label>
            <input class="input" type="text" placeholder="08xxxx" bind:value={form.recipient_phone} />
          </div>
        </div>

        {#if form.doc_type === 'KWITANSI'}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Sejumlah Uang (Rp)</label>
              <input class="input" type="number" min="0" step="any" bind:value={form.subtotal} />
            </div>
            <div class="form-group">
              <label class="form-label">Terbilang Otomatis</label>
              <div class="terbilang-preview">{terbilang(computedTotal)}</div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Untuk Pembayaran</label>
            <textarea class="textarea" rows="2" placeholder="Contoh: Pelunasan pekerjaan instalasi jaringan..." bind:value={form.purpose}></textarea>
          </div>
        {:else}
          <div style="margin:10px 0 8px; display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:0.9rem;">Rincian Item / Jasa</strong>
            <button type="button" class="btn btn-outline btn-sm" on:click={addItem}>+ Tambah Baris</button>
          </div>
          <div class="table-wrap" style="margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>Pilih Stok (Opsional) / Nama Barang &amp; Jasa</th>
                  <th style="width:90px;">Qty</th>
                  <th style="width:110px;">Satuan</th>
                  <th style="width:145px;">Harga Satuan</th>
                  <th style="width:135px; text-align:right;">Subtotal</th>
                  <th style="width:55px;"></th>
                </tr>
              </thead>
              <tbody>
                {#each form.items as item, idx}
                  <tr>
                    <td>
                      {#if stockItems.length > 0}
                        <select
                          class="select"
                          style="margin-bottom:5px; font-size:0.8rem; padding:6px 8px;"
                          bind:value={item.stock_item_id}
                          on:change={() => pickStockItem(idx)}
                        >
                          <option value="">-- Input Manual / Pilih dari Stok Koral --</option>
                          {#each stockItems as st}
                            <option value={String(st.id)}>
                              [Stok: {st.current_stock} {st.unit_name}] {st.name}
                            </option>
                          {/each}
                        </select>
                      {/if}
                      <input class="input" type="text" placeholder="Nama item / barang" bind:value={item.item_name} />
                    </td>
                    <td><input class="input" type="number" min="0.01" step="any" bind:value={item.qty} /></td>
                    <td>
                      <input class="input" list="doc-units-list" placeholder="Ton / pcs" bind:value={item.unit} />
                    </td>
                    <td><input class="input" type="number" min="0" step="any" bind:value={item.unit_price} /></td>
                    <td style="text-align:right; font-weight:700;">{formatRupiah(Number(item.qty || 0) * Number(item.unit_price || 0))}</td>
                    <td>
                      <button type="button" class="btn btn-danger btn-sm" on:click={() => removeItem(idx)}>&times;</button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <datalist id="doc-units-list">
              {#each stockUnits as u}
                <option value={u.name}></option>
              {/each}
            </datalist>
          </div>

          <div class="grid-3">
            <div class="form-group">
              <label class="form-label">Diskon (Rp)</label>
              <input class="input" type="number" min="0" step="any" bind:value={form.discount} />
            </div>
            <div class="form-group">
              <label class="form-label">Pajak / PPN (%)</label>
              <input class="input" type="number" min="0" max="100" step="any" bind:value={form.tax_percent} />
            </div>
            <div class="form-group">
              <label class="form-label">Total Akhir</label>
              <div class="total-box">{formatRupiah(computedTotal)}</div>
            </div>
          </div>
        {/if}

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Metode Pembayaran</label>
            <select class="select" bind:value={form.payment_method}>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Tunai / Cash">Tunai / Cash</option>
              <option value="QRIS">QRIS</option>
              <option value="Giro / Cek">Giro / Cek</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Penandatangan / TTD (Link dari Struktural)</label>
            <select class="select" bind:value={selectedSignerId} on:change={pickSigner}>
              {#if structuralMembers.length === 0}
                <option value="">{form.signed_by} ({form.signed_title})</option>
              {:else}
                {#if !selectedSignerId && form.signed_by}
                  <option value="">{form.signed_by} ({form.signed_title || 'Penandatangan'})</option>
                {/if}
                {#each structuralMembers as sm}
                  <option value={String(sm.id)}>
                    [{sm.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai'}] {sm.full_name} — {sm.position_title}
                  </option>
                {/each}
              {/if}
            </select>
            {#if form.signed_by}
              <div style="font-size:0.74rem; color:#2563eb; font-weight:600;">
                TTD: {form.signed_by} ({form.signed_title || $companySettings.leader_title})
              </div>
            {/if}
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="select" bind:value={form.status}>
              <option value="DRAFT">DRAFT</option>
              <option value="TERKIRIM">TERKIRIM</option>
              <option value="LUNAS">LUNAS</option>
              <option value="BATAL">BATAL</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Catatan Tambahan</label>
          <input class="input" type="text" placeholder="Syarat pembayaran atau catatan..." bind:value={form.notes} />
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showForm = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan {form.doc_type}</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if previewDoc}
  <div class="modal-backdrop">
    <div class="modal-box wide print-sheet">
      <div class="modal-header no-print">
        <h3 class="modal-title">Pratinjau Cetak {previewDoc.doc_type} — {previewDoc.doc_number}</h3>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-primary btn-sm" on:click={() => window.print()}>Cetak / Simpan PDF</button>
          <button class="btn btn-outline btn-sm" on:click={() => (previewDoc = null)}>Tutup</button>
        </div>
      </div>

      <div class="doc-sheet">
        <div class="doc-kop">
          <div>
            <h2 style="margin:0; font-size:1.35rem; color:#0f172a;">{$companySettings.company_name}</h2>
            <div style="font-size:0.82rem; color:#475569;">{$companySettings.tagline}</div>
            <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
              {$companySettings.address} &bull; Telp: {$companySettings.phone} &bull; {$companySettings.email}
            </div>
          </div>
          <div style="text-align:right;">
            <div class="doc-badge-title">{previewDoc.doc_type}</div>
            <div style="font-weight:800; font-size:0.95rem;">{previewDoc.doc_number}</div>
            <div style="font-size:0.8rem; color:#475569;">Tanggal: {formatDateID(previewDoc.doc_date)}</div>
            {#if previewDoc.due_date}
              <div style="font-size:0.8rem; color:#b91c1c;">Jatuh Tempo: {formatDateID(previewDoc.due_date)}</div>
            {/if}
          </div>
        </div>

        {#if previewDoc.doc_type === 'KWITANSI'}
          <div class="kwitansi-box">
            <div class="kw-row"><span>Telah Terima Dari</span><strong>: {previewDoc.recipient_name}</strong></div>
            <div class="kw-row"><span>Uang Sejumlah</span><strong class="kw-terbilang">: # {terbilang(previewDoc.total)} #</strong></div>
            <div class="kw-row"><span>Untuk Pembayaran</span><span>: {previewDoc.purpose}</span></div>
            <div class="kw-row"><span>Metode</span><span>: {previewDoc.payment_method}</span></div>
            <div class="kw-footer">
              <div class="kw-nominal-box">
                <span>Nominal:</span>
                <strong>{formatRupiah(previewDoc.total)}</strong>
              </div>
              <div style="text-align:center; min-width:200px;">
                <div>{$companySettings.city}, {formatDateID(previewDoc.doc_date)}</div>
                <div style="height:64px;"></div>
                <div style="font-weight:800; text-decoration:underline;">{previewDoc.signed_by || $companySettings.leader_name}</div>
                <div style="font-size:0.8rem; color:#64748b;">{previewDoc.signed_title || $companySettings.leader_title}</div>
              </div>
            </div>
          </div>
        {:else}
          <div class="doc-recipient">
            <div style="font-size:0.78rem; color:#64748b; text-transform:uppercase; font-weight:700;">Kepada Yth:</div>
            <div style="font-weight:800; font-size:1rem;">{previewDoc.recipient_name}</div>
            {#if previewDoc.recipient_address}<div>{previewDoc.recipient_address}</div>{/if}
            {#if previewDoc.recipient_phone}<div>Telp: {previewDoc.recipient_phone}</div>{/if}
          </div>

          <table style="margin-top:16px; border:1px solid #e2e8f0;">
            <thead>
              <tr>
                <th>No</th>
                <th>Item / Jasa</th>
                <th style="text-align:center;">Qty</th>
                <th style="text-align:right;">Harga Satuan</th>
                <th style="text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>
              {#each previewDoc.items || [] as item, i}
                <tr>
                  <td>{i + 1}</td>
                  <td>{item.item_name}</td>
                  <td style="text-align:center;">{item.qty} {item.unit}</td>
                  <td style="text-align:right;">{formatRupiah(item.unit_price)}</td>
                  <td style="text-align:right; font-weight:700;">{formatRupiah(item.total_price)}</td>
                </tr>
              {/each}
            </tbody>
          </table>

          <div class="doc-summary-grid">
            <div style="font-size:0.84rem; color:#334155;">
              <div><strong>Pembayaran:</strong> {previewDoc.payment_method}</div>
              <div><strong>Rekening:</strong> {$companySettings.bank_name} - {$companySettings.bank_account} (a.n. {$companySettings.bank_holder})</div>
              {#if previewDoc.notes}<div style="margin-top:6px;"><strong>Catatan:</strong> {previewDoc.notes}</div>{/if}
            </div>
            <div class="sum-totals">
              <div><span>Subtotal</span><span>{formatRupiah(previewDoc.subtotal)}</span></div>
              {#if previewDoc.discount > 0}
                <div><span>Diskon</span><span>- {formatRupiah(previewDoc.discount)}</span></div>
              {/if}
              {#if previewDoc.tax_percent > 0}
                <div><span>PPN ({previewDoc.tax_percent}%)</span><span>{formatRupiah(previewDoc.tax_amount)}</span></div>
              {/if}
              <div class="grand"><span>TOTAL</span><span>{formatRupiah(previewDoc.total)}</span></div>
            </div>
          </div>

          <div style="display:flex; justify-content:flex-end; margin-top:28px;">
            <div style="text-align:center; min-width:200px;">
              <div>{$companySettings.city}, {formatDateID(previewDoc.doc_date)}</div>
              <div style="font-size:0.82rem; color:#64748b;">Hormat Kami,</div>
              <div style="height:60px;"></div>
              <div style="font-weight:800; text-decoration:underline;">{previewDoc.signed_by || $companySettings.leader_name}</div>
              <div style="font-size:0.8rem; color:#64748b;">{previewDoc.signed_title || $companySettings.leader_title}</div>
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .terbilang-preview {
    padding: 10px 12px;
    border-radius: 10px;
    background: #eff6ff;
    color: #1e40af;
    font-weight: 700;
    font-style: italic;
    font-size: 0.86rem;
  }

  .total-box {
    padding: 10px 12px;
    border-radius: 10px;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    color: #166534;
    font-weight: 800;
    font-size: 1rem;
  }

  .doc-sheet {
    border: 1px solid #cbd5e1;
    border-radius: 12px;
    padding: 26px;
    background: #fff;
  }

  .doc-kop {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 16px;
    border-bottom: 3px double #0f172a;
    margin-bottom: 18px;
  }

  .doc-badge-title {
    font-size: 1.45rem;
    font-weight: 800;
    color: #1d4ed8;
    letter-spacing: 0.06em;
  }

  .doc-recipient {
    padding: 12px 14px;
    background: #f8fafc;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    font-size: 0.88rem;
    line-height: 1.5;
  }

  .doc-summary-grid {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    margin-top: 18px;
    flex-wrap: wrap;
  }

  .sum-totals {
    min-width: 250px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.9rem;
  }

  .sum-totals > div {
    display: flex;
    justify-content: space-between;
    gap: 18px;
  }

  .sum-totals .grand {
    border-top: 2px solid #0f172a;
    padding-top: 8px;
    font-size: 1.08rem;
    font-weight: 800;
    color: #0f172a;
  }

  .kwitansi-box {
    border: 2px solid #1e293b;
    padding: 20px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .kw-row {
    display: grid;
    grid-template-columns: 160px 1fr;
    gap: 10px;
    font-size: 0.94rem;
    padding-bottom: 6px;
    border-bottom: 1px dashed #cbd5e1;
  }

  .kw-terbilang {
    background: #f1f5f9;
    padding: 6px 10px;
    border-radius: 6px;
    font-style: italic;
  }

  .kw-footer {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 18px;
    flex-wrap: wrap;
    gap: 16px;
  }

  .kw-nominal-box {
    border: 2px solid #0f172a;
    background: #f8fafc;
    padding: 12px 22px;
    font-size: 1.15rem;
    display: flex;
    gap: 10px;
    align-items: center;
    transform: skewX(-6deg);
  }
</style>
