<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { formatRupiah, formatDateID, todayISO } from '../utils/format.js';

  const CATEGORIES = [
    'Kendaraan',
    'Elektronik & IT',
    'Mesin & Peralatan',
    'Properti / Tanah',
    'Furnitur',
    'Lainnya',
  ];

  const DOC_LABELS = [
    'STNK',
    'BPKB',
    'Foto NOPOL / Plat Nomor',
    'Faktur / Nota Pembelian',
    'Pajak / KIR',
    'Sertifikat / Akta',
    'Kartu Garansi',
    'Foto Kelengkapan Lainnya',
  ];

  let assets = [];
  let filterCat = '';
  let search = '';
  let loading = true;

  // Dedicated detail page state when an asset is clicked
  let selectedAsset = null;
  let zoomImage = null;

  // Quick attachment upload on detail page
  let newDocLabel = 'STNK';
  let quickAttInput;

  // Modal Create / Edit
  let showModal = false;
  let editingId = null;
  let itemPhotoInput;
  let itemPhotoPreview = '';
  let platePhotoInput;
  let platePhotoPreview = '';
  let attachmentQueue = []; // [{ label: 'STNK', file: File, preview: string }]

  let form = createEmptyForm();

  function createEmptyForm() {
    return {
      asset_code: '',
      name: '',
      category: 'Kendaraan',
      specifications: '',
      quantity: 1,
      unit_value: '',
      purchase_date: todayISO(),
      condition_status: 'Baik',
      location: '',
      completeness_notes: '',
      plate_number: '',
    };
  }

  onMount(loadAssets);

  async function loadAssets() {
    loading = true;
    try {
      const data = await apiFetch(
        `/api/assets?category=${encodeURIComponent(filterCat)}&q=${encodeURIComponent(search)}`
      );
      assets = data || [];
      if (selectedAsset) {
        selectedAsset = assets.find((a) => a.id === selectedAsset.id) || null;
      }
    } catch {
      // handled by apiFetch
    } finally {
      loading = false;
    }
  }

  async function openDetailPage(asset) {
    try {
      const fresh = await apiFetch(`/api/assets/${asset.id}`);
      selectedAsset = fresh || asset;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      selectedAsset = asset;
    }
  }

  function backToList() {
    selectedAsset = null;
  }

  function openNewModal() {
    editingId = null;
    form = createEmptyForm();
    itemPhotoPreview = '';
    platePhotoPreview = '';
    attachmentQueue = [];
    if (itemPhotoInput) itemPhotoInput.value = '';
    if (platePhotoInput) platePhotoInput.value = '';
    showModal = true;
  }

  function openEditModal(asset) {
    editingId = asset.id;
    form = {
      asset_code: asset.asset_code,
      name: asset.name,
      category: asset.category,
      specifications: asset.specifications || '',
      quantity: asset.quantity || 1,
      unit_value: asset.unit_value || 0,
      purchase_date: asset.purchase_date || '',
      condition_status: asset.condition_status || 'Baik',
      location: asset.location || '',
      completeness_notes: asset.completeness_notes || '',
      plate_number: asset.plate_number || '',
    };
    itemPhotoPreview = asset.item_photo || '';
    platePhotoPreview = asset.plate_photo || '';
    attachmentQueue = [];
    if (itemPhotoInput) itemPhotoInput.value = '';
    if (platePhotoInput) platePhotoInput.value = '';
    showModal = true;
  }

  function handleItemPhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    itemPhotoPreview = URL.createObjectURL(file);
  }

  function handlePlatePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    platePhotoPreview = URL.createObjectURL(file);
  }

  function addQueueRow() {
    attachmentQueue = [...attachmentQueue, { label: 'STNK', file: null, preview: '' }];
  }

  function handleQueueFile(idx, e) {
    const file = e.target.files?.[0];
    if (!file) return;
    attachmentQueue[idx].file = file;
    attachmentQueue[idx].preview = URL.createObjectURL(file);
    attachmentQueue = [...attachmentQueue];
  }

  function removeQueueRow(idx) {
    attachmentQueue = attachmentQueue.filter((_, i) => i !== idx);
  }

  async function saveAsset() {
    if (!form.name.trim()) {
      alerts.error('Nama aset perusahaan wajib diisi.', 'Validasi Aset');
      return;
    }
    const qty = Number(form.quantity || 0);
    const unitVal = Number(form.unit_value || 0);
    if (qty <= 0 || unitVal < 0) {
      alerts.error('Jumlah unit harus lebih dari 0 dan nilai satuan tidak boleh negatif.', 'Validasi Aset');
      return;
    }

    const fd = new FormData();
    fd.append('asset_code', form.asset_code || '');
    fd.append('name', form.name);
    fd.append('category', form.category);
    fd.append('specifications', form.specifications || '');
    fd.append('quantity', String(qty));
    fd.append('unit_value', String(unitVal));
    fd.append('purchase_date', form.purchase_date || '');
    fd.append('condition_status', form.condition_status || 'Baik');
    fd.append('location', form.location || '');
    fd.append('completeness_notes', form.completeness_notes || '');
    fd.append('plate_number', form.plate_number || '');

    const itemFile = itemPhotoInput?.files?.[0];
    if (itemFile) {
      fd.append('item_photo', itemFile);
    }

    const plateFile = platePhotoInput?.files?.[0];
    if (plateFile) {
      fd.append('plate_photo', plateFile);
    }

    for (const q of attachmentQueue) {
      if (q.file) {
        fd.append('attachments', q.file);
        fd.append('attachment_labels', q.label || 'Surat Kelengkapan');
      }
    }

    try {
      if (editingId) {
        await apiFetch(`/api/assets/${editingId}`, {
          method: 'PUT',
          body: fd,
          isFormData: true,
          notifySuccess: true,
          successTitle: 'Aset Diperbarui',
        });
      } else {
        await apiFetch('/api/assets', {
          method: 'POST',
          body: fd,
          isFormData: true,
          notifySuccess: true,
          successTitle: 'Aset Disimpan',
        });
      }
      showModal = false;
      await loadAssets();
    } catch {
      // handled
    }
  }

  async function uploadQuickAttachment() {
    if (!selectedAsset) return;
    const file = quickAttInput?.files?.[0];
    if (!file) {
      alerts.error('Pilih file foto surat/kelengkapan terlebih dahulu.', 'Validasi Lampiran');
      return;
    }
    const fd = new FormData();
    fd.append('doc_label', newDocLabel);
    fd.append('photo', file);

    try {
      await apiFetch(`/api/assets/${selectedAsset.id}/attachments`, {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: 'Surat/Kelengkapan Ditambahkan',
      });
      if (quickAttInput) quickAttInput.value = '';
      await openDetailPage(selectedAsset);
      await loadAssets();
    } catch {
      // handled
    }
  }

  async function deleteAttachment(att) {
    if (!confirm(`Hapus foto lampiran "${att.doc_label}"?`)) return;
    try {
      await apiFetch(`/api/assets/attachments/${att.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Lampiran Dihapus',
      });
      await openDetailPage(selectedAsset);
      await loadAssets();
    } catch {
      // handled
    }
  }

  async function deleteAsset(asset) {
    if (!confirm(`Hapus aset "${asset.name}" (${asset.asset_code}) beserta seluruh lampirannya?`)) return;
    try {
      await apiFetch(`/api/assets/${asset.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Aset Dihapus',
      });
      if (selectedAsset?.id === asset.id) selectedAsset = null;
      await loadAssets();
    } catch {
      // handled
    }
  }

  $: liveFormTotal = Number(form.quantity || 0) * Number(form.unit_value || 0);
  $: grandTotalValue = assets.reduce((s, a) => s + Number(a.total_value || 0), 0);
  $: totalUnits = assets.reduce((s, a) => s + Number(a.quantity || 0), 0);
  $: totalAttachments = assets.reduce((s, a) => s + (a.attachments ? a.attachments.length : 0), 0);
</script>

{#if selectedAsset}
  <!-- DEDICATED ASSET DETAIL + KUMPULAN LIST ASET & NOMINAL PAGE -->
  <div class="page-header no-print">
    <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
      <button class="btn btn-outline" on:click={backToList}>&larr; Kembali ke Daftar Aset</button>
      <div>
        <h1 class="page-title">{selectedAsset.name}</h1>
        <p class="page-subtitle">
          Kode: <strong>{selectedAsset.asset_code}</strong> &bull; Kategori: <strong>{selectedAsset.category}</strong>
        </p>
      </div>
    </div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button class="btn btn-outline" on:click={() => window.print()}>Cetak / PDF</button>
      <button class="btn btn-primary" on:click={() => openEditModal(selectedAsset)}>Edit Aset</button>
      <button class="btn btn-danger" on:click={() => deleteAsset(selectedAsset)}>Hapus</button>
    </div>
  </div>

  <div class="grid-2 print-sheet" style="margin-bottom:20px;">
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <h3 style="margin:0;">Foto Barang &amp; Identitas Aset</h3>
        <span class="badge {selectedAsset.condition_status === 'Baik' ? 'badge-success' : selectedAsset.condition_status === 'Perlu Servis' ? 'badge-warning' : 'badge-danger'}">
          {selectedAsset.condition_status}
        </span>
      </div>

      {#if selectedAsset.item_photo}
        <img
          src={selectedAsset.item_photo}
          alt={selectedAsset.name}
          class="detail-hero-img"
          on:click={() => (zoomImage = { src: selectedAsset.item_photo, title: selectedAsset.name })}
        />
      {:else}
        <div class="no-photo-box">Belum ada foto barang</div>
      {/if}

      <div class="nominal-banner">
        <div>
          <div style="font-size:0.78rem; text-transform:uppercase; font-weight:700; color:#0369a1;">Total Nilai Aset Ini</div>
          <div style="font-size:1.65rem; font-weight:800; color:#0f172a;">{formatRupiah(selectedAsset.total_value)}</div>
        </div>
        <div style="text-align:right; font-size:0.84rem; color:#334155;">
          <div><strong>{selectedAsset.quantity}</strong> unit &times; {formatRupiah(selectedAsset.unit_value)}</div>
          <div>Perolehan: {formatDateID(selectedAsset.purchase_date)}</div>
        </div>
      </div>

      <div class="detail-meta-grid">
        <div><span>Kode Aset</span><strong>{selectedAsset.asset_code}</strong></div>
        <div><span>Kategori</span><strong>{selectedAsset.category}</strong></div>
        <div><span>Lokasi</span><strong>{selectedAsset.location || '-'}</strong></div>
        <div><span>Kondisi</span><strong>{selectedAsset.condition_status}</strong></div>
        {#if selectedAsset.plate_number || selectedAsset.category === 'Kendaraan'}
          <div><span>NOPOL / Plat Nomor</span><strong>{selectedAsset.plate_number || '-'}</strong></div>
        {/if}
      </div>

      {#if selectedAsset.plate_photo}
        <div class="detail-box" style="margin-bottom:10px;">
          <div class="db-label">Foto NOPOL / Plat Nomor ({selectedAsset.plate_number || 'Kendaraan'})</div>
          <img
            src={selectedAsset.plate_photo}
            alt="Foto NOPOL {selectedAsset.plate_number}"
            style="width:100%; max-height:170px; object-fit:cover; border-radius:8px; cursor:zoom-in; margin-top:4px;"
            on:click={() => (zoomImage = { src: selectedAsset.plate_photo, title: `Foto NOPOL — ${selectedAsset.plate_number || selectedAsset.name}` })}
          />
        </div>
      {/if}

      <div class="detail-box">
        <div class="db-label">Spesifikasi Lengkap</div>
        <div class="db-text">{selectedAsset.specifications || '-'}</div>
      </div>

      <div class="detail-box" style="margin-top:10px;">
        <div class="db-label">Kelengkapan Surat / Aksesoris</div>
        <div class="db-text">{selectedAsset.completeness_notes || '-'}</div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin-top:0;">Foto Surat &amp; Dokumen Kelengkapan</h3>
      <p style="margin-top:0; font-size:0.84rem; color:#64748b;">
        Lampiran foto STNK, BPKB, Faktur Pembelian, Sertifikat, atau kelengkapan lainnya.
      </p>

      <div class="quick-upload-box no-print">
        <div class="grid-2" style="gap:8px;">
          <select class="select" bind:value={newDocLabel}>
            {#each DOC_LABELS as lbl}
              <option value={lbl}>{lbl}</option>
            {/each}
          </select>
          <input class="input" type="file" accept="image/*" bind:this={quickAttInput} />
        </div>
        <button class="btn btn-primary btn-sm" style="margin-top:8px;" on:click={uploadQuickAttachment}>
          + Upload Foto Surat / Kelengkapan
        </button>
      </div>

      {#if (selectedAsset.attachments || []).length === 0}
        <div style="text-align:center; padding:32px; color:#64748b; border:1px dashed #cbd5e1; border-radius:12px;">
          Belum ada foto surat/kelengkapan yang diunggah untuk aset ini.
        </div>
      {:else}
        <div class="att-grid">
          {#each selectedAsset.attachments as att}
            <div class="att-card">
              <img
                src={att.file_path}
                alt={att.doc_label}
                class="att-img"
                on:click={() => (zoomImage = { src: att.file_path, title: `${selectedAsset.name} — ${att.doc_label}` })}
              />
              <div class="att-footer">
                <div>
                  <div style="font-weight:800; font-size:0.82rem;">{att.doc_label}</div>
                  <div style="font-size:0.72rem; color:#64748b;">{att.original_name || ''}</div>
                </div>
                <button class="btn btn-danger btn-sm no-print" on:click={() => deleteAttachment(att)}>&times;</button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <!-- KUMPULAN LIST ASET & NOMINALNYA -->
  <div class="card print-sheet">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div>
        <h3 style="margin:0;">Kumpulan List Aset Perusahaan &amp; Nominal</h3>
        <p style="margin:3px 0 0; font-size:0.82rem; color:#64748b;">Klik baris aset lain untuk membuka detailnya.</p>
      </div>
      <div class="grand-total-pill">
        Total Nominal Seluruh Aset: <strong>{formatRupiah(grandTotalValue)}</strong>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama Aset &amp; Spesifikasi</th>
            <th>Kategori</th>
            <th style="text-align:center;">Qty</th>
            <th style="text-align:right;">Nilai Satuan</th>
            <th style="text-align:right;">Total Nilai</th>
          </tr>
        </thead>
        <tbody>
          {#each assets as a}
            <tr
              class="clickable-row"
              class:selected-row={a.id === selectedAsset.id}
              on:click={() => openDetailPage(a)}
            >
              <td><strong>{a.asset_code}</strong></td>
              <td>
                <div style="font-weight:700;">{a.name}</div>
                {#if a.specifications}
                  <div style="font-size:0.76rem; color:#64748b;">{a.specifications}</div>
                {/if}
              </td>
              <td><span class="badge badge-info">{a.category}</span></td>
              <td style="text-align:center;">{a.quantity}</td>
              <td style="text-align:right;">{formatRupiah(a.unit_value)}</td>
              <td style="text-align:right; font-weight:800; color:#0f172a;">{formatRupiah(a.total_value)}</td>
            </tr>
          {/each}
          <tr style="background:#f8fafc;">
            <td colspan="3" style="font-weight:800;">GRAND TOTAL ({assets.length} Jenis Aset / {totalUnits} Unit)</td>
            <td style="text-align:center; font-weight:800;">{totalUnits}</td>
            <td></td>
            <td style="text-align:right; font-weight:800; font-size:1rem; color:#059669;">{formatRupiah(grandTotalValue)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
{:else}
  <!-- MAIN ASSET LIST PAGE -->
  <div class="page-header no-print">
    <div>
      <h1 class="page-title">Aset Perusahaan</h1>
      <p class="page-subtitle">Inventaris aset lengkap dengan spesifikasi, nilai nominal, foto barang, dan foto surat kelengkapan.</p>
    </div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button class="btn btn-outline" on:click={() => window.print()}>Cetak Rekap Aset</button>
      <button class="btn btn-primary" on:click={openNewModal}>+ Tambah Aset Perusahaan</button>
    </div>
  </div>

  <div class="grid-4" style="margin-bottom:18px;">
    <div class="kpi-box teal">
      <div class="kpi-label">Total Nilai Seluruh Aset</div>
      <div class="kpi-val">{formatRupiah(grandTotalValue)}</div>
      <div class="kpi-sub">Akumulasi nominal inventaris</div>
    </div>
    <div class="kpi-box blue">
      <div class="kpi-label">Total Jenis Aset</div>
      <div class="kpi-val">{assets.length}</div>
      <div class="kpi-sub">Item aset terdaftar</div>
    </div>
    <div class="kpi-box indigo">
      <div class="kpi-label">Total Jumlah Unit</div>
      <div class="kpi-val">{totalUnits}</div>
      <div class="kpi-sub">Unit barang / kendaraan</div>
    </div>
    <div class="kpi-box amber">
      <div class="kpi-label">Foto Surat / Kelengkapan</div>
      <div class="kpi-val">{totalAttachments}</div>
      <div class="kpi-sub">STNK, BPKB, Faktur, dll.</div>
    </div>
  </div>

  <div class="tabs no-print">
    <button class="tab-btn" class:active={filterCat === ''} on:click={() => { filterCat = ''; loadAssets(); }}>
      Semua Kategori
    </button>
    {#each CATEGORIES as cat}
      <button class="tab-btn" class:active={filterCat === cat} on:click={() => { filterCat = cat; loadAssets(); }}>
        {cat}
      </button>
    {/each}
  </div>

  <div class="card print-sheet">
    <div class="no-print" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
      <input
        class="input"
        style="max-width:340px;"
        type="text"
        placeholder="Cari kode, nama aset, spesifikasi, kelengkapan..."
        bind:value={search}
        on:input={loadAssets}
      />
      <div style="font-size:0.84rem; color:#64748b;">
        Klik salah satu aset untuk membuka halaman detail &amp; kumpulan nominal aset.
      </div>
    </div>

    {#if loading}
      <div style="text-align:center; padding:36px; color:#64748b;">Memuat data aset...</div>
    {:else if assets.length === 0}
      <div style="text-align:center; padding:44px; color:#64748b;">
        Belum ada aset perusahaan terdaftar. Klik <strong>+ Tambah Aset Perusahaan</strong> untuk mulai mencatat.
      </div>
    {:else}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Barang</th>
              <th>Kode &amp; Nama Aset</th>
              <th>Spesifikasi &amp; Kelengkapan</th>
              <th style="text-align:center;">Qty</th>
              <th style="text-align:right;">Nilai Satuan</th>
              <th style="text-align:right;">Total Nilai</th>
              <th class="no-print" style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {#each assets as asset}
              <tr class="clickable-row" on:click={() => openDetailPage(asset)}>
                <td style="width:72px;">
                  {#if asset.item_photo}
                    <img src={asset.item_photo} alt={asset.name} class="row-thumb" />
                  {:else}
                    <div class="row-thumb placeholder">AST</div>
                  {/if}
                </td>
                <td>
                  <div style="font-weight:800; color:#0f172a;">{asset.name}</div>
                  <div style="font-size:0.76rem; color:#64748b; display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin-top:2px;">
                    <span>{asset.asset_code}</span>
                    <span class="badge badge-info">{asset.category}</span>
                    {#if asset.plate_number}
                      <span class="plate-pill">{asset.plate_number}</span>
                    {/if}
                  </div>
                </td>
                <td>
                  <div style="font-size:0.82rem; color:#334155;">{asset.specifications || '-'}</div>
                  <div style="font-size:0.75rem; color:#0369a1; margin-top:3px;">
                    Surat/Foto: <strong>{(asset.attachments || []).length}</strong> lampiran
                    {#if asset.completeness_notes} &bull; {asset.completeness_notes}{/if}
                  </div>
                </td>
                <td style="text-align:center; font-weight:700;">{asset.quantity}</td>
                <td style="text-align:right;">{formatRupiah(asset.unit_value)}</td>
                <td style="text-align:right; font-weight:800; color:#059669;">{formatRupiah(asset.total_value)}</td>
                <td class="no-print" style="text-align:center;" on:click|stopPropagation>
                  <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                    <button class="btn btn-primary btn-sm" on:click={() => openDetailPage(asset)}>Detail</button>
                    <button class="btn btn-outline btn-sm" on:click={() => openEditModal(asset)}>Edit</button>
                    <button class="btn btn-danger btn-sm" on:click={() => deleteAsset(asset)}>Hapus</button>
                  </div>
                </td>
              </tr>
            {/each}
            <tr style="background:#f8fafc;">
              <td colspan="3" style="font-weight:800;">TOTAL KESELURUHAN ASET</td>
              <td style="text-align:center; font-weight:800;">{totalUnits}</td>
              <td></td>
              <td style="text-align:right; font-weight:800; font-size:1rem; color:#059669;">{formatRupiah(grandTotalValue)}</td>
              <td class="no-print"></td>
            </tr>
          </tbody>
        </table>
      </div>
    {/if}
  </div>
{/if}

{#if showModal}
  <div class="modal-backdrop no-print">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">{editingId ? 'Edit Data Aset Perusahaan' : 'Tambah Aset Perusahaan Baru'}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showModal = false)}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveAsset}>
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Nama Aset / Barang</label>
            <input class="input" type="text" placeholder="Contoh: Toyota Hilux / Laptop Dell" bind:value={form.name} />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori Aset</label>
            <select class="select" bind:value={form.category}>
              {#each CATEGORIES as cat}
                <option value={cat}>{cat}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Kode Aset (Opsional, otomatis jika kosong)</label>
            <input class="input" type="text" placeholder="AST-202612-0001" bind:value={form.asset_code} disabled={Boolean(editingId)} />
          </div>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Jumlah (Qty)</label>
            <input class="input" type="number" min="0.01" step="any" bind:value={form.quantity} />
          </div>
          <div class="form-group">
            <label class="form-label">Nilai Satuan (Rp)</label>
            <input class="input" type="number" min="0" step="any" placeholder="Contoh: 185000000" bind:value={form.unit_value} />
          </div>
          <div class="form-group">
            <label class="form-label">Total Nilai Otomatis</label>
            <div class="total-preview">{formatRupiah(liveFormTotal)}</div>
          </div>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Tanggal Perolehan</label>
            <input class="input" type="date" bind:value={form.purchase_date} />
          </div>
          <div class="form-group">
            <label class="form-label">Kondisi Barang</label>
            <select class="select" bind:value={form.condition_status}>
              <option value="Baik">Baik</option>
              <option value="Perlu Servis">Perlu Servis</option>
              <option value="Rusak">Rusak</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Lokasi Penempatan</label>
            <input class="input" type="text" placeholder="Kantor Pusat / Gudang / Proyek" bind:value={form.location} />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Spesifikasi Lengkap</label>
            <textarea class="textarea" rows="3" placeholder="Merk, tipe, tahun, no. rangka/mesin, serial number, RAM/CPU, dll." bind:value={form.specifications}></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Keterangan Kelengkapan</label>
            <textarea class="textarea" rows="3" placeholder="Contoh: STNK aktif s/d 2028, BPKB di brankas, kunci cadangan, faktur asli..." bind:value={form.completeness_notes}></textarea>
          </div>
        </div>

        {#if form.category === 'Kendaraan'}
          <div class="nopol-panel">
            <div style="font-weight:800; font-size:0.86rem; color:#0369a1; margin-bottom:10px;">
              Identitas NOPOL / Plat Nomor Kendaraan
            </div>
            <div class="grid-2">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">NOPOL / Plat Nomor</label>
                <input
                  class="input"
                  type="text"
                  placeholder="Contoh: B 1234 XYZ"
                  style="text-transform:uppercase; font-weight:700;"
                  bind:value={form.plate_number}
                />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Upload Foto NOPOL / Plat Nomor</label>
                <input class="input" type="file" accept="image/*" bind:this={platePhotoInput} on:change={handlePlatePhotoChange} />
              </div>
            </div>
            {#if platePhotoPreview}
              <img src={platePhotoPreview} alt="Preview NOPOL" style="width:100%; max-height:140px; object-fit:cover; border-radius:10px; margin-top:10px; border:1px solid #bae6fd;" />
            {/if}
          </div>
        {/if}

        <div class="grid-2">
          <div class="upload-panel">
            <label class="form-label">Upload Gambar Barang</label>
            <input class="input" type="file" accept="image/*" bind:this={itemPhotoInput} on:change={handleItemPhotoChange} />
            {#if itemPhotoPreview}
              <img src={itemPhotoPreview} alt="Preview Barang" style="width:100%; max-height:170px; object-fit:cover; border-radius:10px; margin-top:10px; border:1px solid #cbd5e1;" />
            {/if}
          </div>

          <div class="upload-panel">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <label class="form-label" style="margin:0;">Upload Foto Surat / Kelengkapan (STNK, BPKB, dll.)</label>
              <button type="button" class="btn btn-outline btn-sm" on:click={addQueueRow}>+ Tambah Surat</button>
            </div>
            {#if attachmentQueue.length === 0}
              <div style="font-size:0.8rem; color:#64748b;">Klik <strong>+ Tambah Surat</strong> jika ingin melampirkan foto STNK, BPKB, Faktur, atau dokumen lain.</div>
            {:else}
              {#each attachmentQueue as q, idx}
                <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
                  <select class="select" style="max-width:160px;" bind:value={q.label}>
                    {#each DOC_LABELS as lbl}
                      <option value={lbl}>{lbl}</option>
                    {/each}
                  </select>
                  <input class="input" type="file" accept="image/*" on:change={(e) => handleQueueFile(idx, e)} />
                  <button type="button" class="btn btn-danger btn-sm" on:click={() => removeQueueRow(idx)}>&times;</button>
                </div>
              {/each}
            {/if}
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:16px;">
          <button type="button" class="btn btn-outline" on:click={() => (showModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">{editingId ? 'Simpan Perubahan Aset' : 'Simpan Aset Perusahaan'}</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if zoomImage}
  <div class="modal-backdrop no-print" on:click={() => (zoomImage = null)}>
    <div class="modal-box" on:click|stopPropagation>
      <div class="modal-header">
        <h3 class="modal-title">{zoomImage.title}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (zoomImage = null)}>Tutup</button>
      </div>
      <img src={zoomImage.src} alt={zoomImage.title} style="width:100%; max-height:72vh; object-fit:contain; border-radius:10px; background:#0f172a;" />
    </div>
  </div>
{/if}

<style>
  .kpi-box {
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 15px;
    padding: 16px 18px;
    box-shadow: var(--shadow);
    border-top: 4px solid #0ea5e9;
  }
  .kpi-box.teal { border-top-color: #10b981; }
  .kpi-box.blue { border-top-color: #0284c7; }
  .kpi-box.indigo { border-top-color: #6366f1; }
  .kpi-box.amber { border-top-color: #d97706; }

  .kpi-label {
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--text-muted);
    text-transform: uppercase;
  }

  .kpi-val {
    font-size: 1.35rem;
    font-weight: 800;
    margin: 6px 0 3px;
    color: var(--text);
  }

  .kpi-sub {
    font-size: 0.76rem;
    color: var(--text-muted);
  }

  .row-thumb {
    width: 56px;
    height: 56px;
    border-radius: 10px;
    object-fit: cover;
    border: 1px solid #e2e8f0;
  }

  .row-thumb.placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f1f5f9;
    color: #64748b;
    font-weight: 800;
    font-size: 0.75rem;
  }

  .clickable-row {
    cursor: pointer;
    transition: background 0.16s ease;
  }

  .clickable-row:hover td {
    background: #eff6ff !important;
  }

  .selected-row td {
    background: #dbeafe !important;
  }

  .total-preview {
    padding: 10px 12px;
    border-radius: 10px;
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    color: #065f46;
    font-weight: 800;
  }

  .upload-panel {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 12px;
  }

  .detail-hero-img {
    width: 100%;
    max-height: 260px;
    object-fit: cover;
    border-radius: 12px;
    border: 1px solid #e2e8f0;
    cursor: zoom-in;
    margin-bottom: 14px;
  }

  .no-photo-box {
    padding: 40px;
    text-align: center;
    background: #f8fafc;
    border: 1px dashed #cbd5e1;
    border-radius: 12px;
    color: #64748b;
    margin-bottom: 14px;
  }

  .nominal-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    padding: 14px 16px;
    border-radius: 12px;
    background: linear-gradient(135deg, #f0f9ff 0%, #ecfdf5 100%);
    border: 1px solid #bae6fd;
    margin-bottom: 14px;
  }

  .detail-meta-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin-bottom: 12px;
  }

  .detail-meta-grid > div {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    font-size: 0.84rem;
  }

  .detail-meta-grid span {
    font-size: 0.72rem;
    color: #64748b;
    font-weight: 700;
  }

  .detail-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px;
  }

  .db-label {
    font-size: 0.75rem;
    font-weight: 700;
    color: #64748b;
    text-transform: uppercase;
    margin-bottom: 4px;
  }

  .db-text {
    white-space: pre-line;
    font-size: 0.88rem;
    line-height: 1.5;
  }

  .quick-upload-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 12px;
    margin-bottom: 14px;
  }

  .att-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
    gap: 12px;
  }

  .att-card {
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    overflow: hidden;
    background: #fff;
  }

  .att-img {
    width: 100%;
    height: 130px;
    object-fit: cover;
    cursor: zoom-in;
    display: block;
  }

  .att-footer {
    padding: 8px 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .grand-total-pill {
    padding: 8px 14px;
    border-radius: 10px;
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    color: #065f46;
    font-size: 0.9rem;
  }

  .plate-pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 6px;
    background: #0f172a;
    color: #f8fafc;
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.05em;
  }

  .nopol-panel {
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    border-radius: 12px;
    padding: 14px;
    margin-bottom: 14px;
  }
</style>
