<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { formatRupiah, formatDateID, todayISO } from '../utils/format.js';

  let tab = 'items'; // 'items' | 'movements' | 'units'
  let items = [];
  let units = [];
  let movements = [];
  let search = '';
  let filterMovType = '';

  let zoomImage = null;

  // Modals
  let showItemModal = false;
  let editingItemId = null;
  let itemForm = {
    item_code: '',
    name: '',
    category: 'Hasil Stone Crusher',
    unit_name: 'Ton',
    current_stock: 0,
    default_price: 0,
    notes: '',
  };

  let showMovModal = false;
  let weighPhotoInput;
  let weighPhotoPreview = '';
  let movForm = {
    stock_item_id: '',
    movement_type: 'IN',
    movement_date: todayISO(),
    quantity: '',
    unit_name: 'Ton',
    source_type: 'STONE_CRUSHER',
    weighbridge_factory: '',
    weigh_ticket_number: '',
    gross_weight: '',
    tare_weight: '',
    net_weight: '',
    reference: '',
    notes: '',
  };

  let unitForm = { name: '', symbol: '' };

  onMount(loadAll);

  async function loadAll() {
    try {
      const [uData, iData, mData] = await Promise.all([
        apiFetch('/api/stock-units'),
        apiFetch(`/api/stock-items?q=${encodeURIComponent(search)}`),
        apiFetch(`/api/stock-movements?movement_type=${encodeURIComponent(filterMovType)}&q=${encodeURIComponent(search)}`),
      ]);
      units = uData || [];
      items = iData || [];
      movements = mData || [];
    } catch {
      // handled
    }
  }

  function openNewItem() {
    editingItemId = null;
    itemForm = {
      item_code: '',
      name: '',
      category: 'Hasil Stone Crusher',
      unit_name: units[0]?.name || 'Ton',
      current_stock: 0,
      default_price: 0,
      notes: '',
    };
    showItemModal = true;
  }

  function openEditItem(it) {
    editingItemId = it.id;
    itemForm = {
      item_code: it.item_code,
      name: it.name,
      category: it.category || 'Hasil Stone Crusher',
      unit_name: it.unit_name || 'Ton',
      current_stock: it.current_stock || 0,
      default_price: it.default_price || 0,
      notes: it.notes || '',
    };
    showItemModal = true;
  }

  async function saveItem() {
    if (!itemForm.name.trim()) {
      alerts.error('Nama barang/koral wajib diisi.', 'Validasi Stok');
      return;
    }
    try {
      if (editingItemId) {
        await apiFetch(`/api/stock-items/${editingItemId}`, {
          method: 'PUT',
          body: itemForm,
          notifySuccess: true,
          successTitle: 'Barang Stok Diperbarui',
        });
      } else {
        await apiFetch('/api/stock-items', {
          method: 'POST',
          body: {
            ...itemForm,
            current_stock: Number(itemForm.current_stock || 0),
            default_price: Number(itemForm.default_price || 0),
          },
          notifySuccess: true,
          successTitle: 'Barang Stok Ditambahkan',
        });
      }
      showItemModal = false;
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteItem(it) {
    if (!confirm(`Hapus barang stok "${it.name}" beserta riwayat mutasinya?`)) return;
    try {
      await apiFetch(`/api/stock-items/${it.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Barang Stok Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  }

  function openMovModal(type = 'IN', preselectItem = null) {
    const picked = preselectItem || items[0] || null;
    movForm = {
      stock_item_id: picked ? String(picked.id) : '',
      movement_type: type,
      movement_date: todayISO(),
      quantity: '',
      unit_name: picked?.unit_name || units[0]?.name || 'Ton',
      source_type: type === 'IN' ? 'STONE_CRUSHER' : 'MANUAL_OUT',
      weighbridge_factory: '',
      weigh_ticket_number: '',
      gross_weight: '',
      tare_weight: '',
      net_weight: '',
      reference: '',
      notes: '',
    };
    weighPhotoPreview = '';
    if (weighPhotoInput) weighPhotoInput.value = '';
    showMovModal = true;
  }

  function onSelectMovItem() {
    const it = items.find((x) => String(x.id) === String(movForm.stock_item_id));
    if (it) {
      movForm.unit_name = it.unit_name;
    }
  }

  function recalcNetWeight() {
    const g = Number(movForm.gross_weight || 0);
    const t = Number(movForm.tare_weight || 0);
    if (g > 0) {
      const net = Math.max(0, Number((g - t).toFixed(3)));
      movForm.net_weight = net;
      movForm.quantity = net;
    }
  }

  function handleWeighPhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    weighPhotoPreview = URL.createObjectURL(file);
  }

  async function saveMovement() {
    const qty = Number(movForm.quantity || movForm.net_weight || 0);
    if (!movForm.stock_item_id || qty <= 0) {
      alerts.error('Pilih barang stok dan isi jumlah / netto (> 0).', 'Validasi Mutasi Stok');
      return;
    }

    const fd = new FormData();
    fd.append('stock_item_id', String(movForm.stock_item_id));
    fd.append('movement_type', movForm.movement_type);
    fd.append('movement_date', movForm.movement_date);
    fd.append('quantity', String(qty));
    fd.append('unit_name', movForm.unit_name || 'Ton');
    fd.append('source_type', movForm.source_type);
    fd.append('weighbridge_factory', movForm.weighbridge_factory || '');
    fd.append('weigh_ticket_number', movForm.weigh_ticket_number || '');
    fd.append('gross_weight', String(Number(movForm.gross_weight || 0)));
    fd.append('tare_weight', String(Number(movForm.tare_weight || 0)));
    fd.append('net_weight', String(Number(movForm.net_weight || qty)));
    fd.append('reference', movForm.reference || '');
    fd.append('notes', movForm.notes || '');

    const file = weighPhotoInput?.files?.[0];
    if (file) {
      fd.append('weigh_photo', file);
    }

    try {
      await apiFetch('/api/stock-movements', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: movForm.movement_type === 'IN' ? 'Stok Masuk Tercatat' : 'Stok Keluar Tercatat',
      });
      showMovModal = false;
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteMovement(m) {
    if (!confirm(`Hapus riwayat ${m.movement_number} dan sesuaikan kembali saldo stoknya?`)) return;
    try {
      await apiFetch(`/api/stock-movements/${m.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Mutasi Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  }

  async function saveUnit() {
    if (!unitForm.name.trim()) {
      alerts.error('Nama satuan baru wajib diisi.', 'Validasi Satuan');
      return;
    }
    try {
      await apiFetch('/api/stock-units', {
        method: 'POST',
        body: unitForm,
        notifySuccess: true,
        successTitle: 'Satuan Ditambahkan',
      });
      unitForm = { name: '', symbol: '' };
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteUnit(u) {
    if (!confirm(`Hapus satuan "${u.name}"?`)) return;
    try {
      await apiFetch(`/api/stock-units/${u.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Satuan Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  }

  $: totalIn = movements.filter((m) => m.movement_type === 'IN').length;
  $: totalOut = movements.filter((m) => m.movement_type === 'OUT').length;
  $: totalWeighPhotos = movements.filter((m) => Boolean(m.weigh_photo)).length;
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Stok Koral, Satuan &amp; Timbangan Pabrik</h1>
    <p class="page-subtitle">
      Kelola hasil penghancur batu (stone crusher), satuan tonase/kustom, bukti foto timbangan pabrik, dan integrasi pengeluaran via Invoice.
    </p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline" on:click={openNewItem}>+ Barang Stok Baru</button>
    <button class="btn btn-success" on:click={() => openMovModal('IN')}>+ Stok Masuk / Timbang</button>
    <button class="btn btn-danger" on:click={() => openMovModal('OUT')}>- Stok Keluar Manual</button>
  </div>
</div>

<div class="grid-4" style="margin-bottom:18px;">
  <div class="kpi-box blue">
    <div class="kpi-label">Jenis Material / Koral</div>
    <div class="kpi-val">{items.length}</div>
    <div class="kpi-sub">Master barang stok aktif</div>
  </div>
  <div class="kpi-box green">
    <div class="kpi-label">Transaksi Stok Masuk</div>
    <div class="kpi-val">{totalIn}</div>
    <div class="kpi-sub">Hasil crusher &amp; timbangan</div>
  </div>
  <div class="kpi-box red">
    <div class="kpi-label">Transaksi Stok Keluar</div>
    <div class="kpi-val">{totalOut}</div>
    <div class="kpi-sub">Melalui Invoice / Nota / Manual</div>
  </div>
  <div class="kpi-box amber">
    <div class="kpi-label">Bukti Foto Timbangan</div>
    <div class="kpi-val">{totalWeighPhotos}</div>
    <div class="kpi-sub">Slip timbangan pabrik tersimpan</div>
  </div>
</div>

<div class="tabs">
  <button class="tab-btn" class:active={tab === 'items'} on:click={() => (tab = 'items')}>
    Daftar Stok Material ({items.length})
  </button>
  <button class="tab-btn" class:active={tab === 'movements'} on:click={() => (tab = 'movements')}>
    Riwayat &amp; Foto Timbangan ({movements.length})
  </button>
  <button class="tab-btn" class:active={tab === 'units'} on:click={() => (tab = 'units')}>
    Kelola Satuan Manual ({units.length})
  </button>
</div>

{#if tab === 'items'}
  <div class="card">
    <div style="margin-bottom:14px;">
      <input
        class="input"
        style="max-width:320px;"
        type="text"
        placeholder="Cari nama koral / kode / kategori..."
        bind:value={search}
        on:input={loadAll}
      />
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kode &amp; Nama Barang</th>
            <th>Kategori</th>
            <th style="text-align:right;">Stok Tersedia</th>
            <th style="text-align:right;">Harga Default / Satuan</th>
            <th>Catatan</th>
            <th style="text-align:center;">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {#if items.length === 0}
            <tr>
              <td colspan="6" style="text-align:center; padding:34px; color:#64748b;">
                Belum ada barang stok (misal: Koral 1/2, Abu Batu). Klik <strong>+ Barang Stok Baru</strong> untuk memulai.
              </td>
            </tr>
          {:else}
            {#each items as it}
              <tr>
                <td>
                  <div style="font-weight:800;">{it.name}</div>
                  <div style="font-size:0.76rem; color:#64748b;">{it.item_code}</div>
                </td>
                <td><span class="badge badge-info">{it.category}</span></td>
                <td style="text-align:right;">
                  <strong style="font-size:1.02rem; color:{it.current_stock > 0 ? '#16a34a' : '#dc2626'};">
                    {it.current_stock}
                  </strong>
                  <span style="font-weight:700; color:#475569;"> {it.unit_name}</span>
                </td>
                <td style="text-align:right;">{formatRupiah(it.default_price)} / {it.unit_name}</td>
                <td style="font-size:0.82rem; color:#64748b;">{it.notes || '-'}</td>
                <td style="text-align:center;">
                  <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                    <button class="btn btn-success btn-sm" on:click={() => openMovModal('IN', it)}>+ Masuk</button>
                    <button class="btn btn-outline btn-sm" on:click={() => openEditItem(it)}>Edit</button>
                    <button class="btn btn-danger btn-sm" on:click={() => deleteItem(it)}>Hapus</button>
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
{:else if tab === 'movements'}
  <div class="card">
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
      <input
        class="input"
        style="max-width:280px;"
        type="text"
        placeholder="Cari no mutasi, pabrik timbang, tiket..."
        bind:value={search}
        on:input={loadAll}
      />
      <select class="select" style="max-width:190px;" bind:value={filterMovType} on:change={loadAll}>
        <option value="">Semua Tipe</option>
        <option value="IN">Stok Masuk (IN)</option>
        <option value="OUT">Stok Keluar (OUT)</option>
      </select>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nomor &amp; Tanggal</th>
            <th>Barang</th>
            <th>Tipe &amp; Sumber</th>
            <th>Timbangan Pabrik &amp; Berat</th>
            <th>Bukti Foto</th>
            <th style="text-align:right;">Jumlah</th>
            <th style="text-align:center;">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {#if movements.length === 0}
            <tr><td colspan="7" style="text-align:center; padding:34px; color:#64748b;">Belum ada riwayat masuk/keluar stok.</td></tr>
          {:else}
            {#each movements as m}
              <tr>
                <td>
                  <div style="font-weight:800;">{m.movement_number}</div>
                  <div style="font-size:0.75rem; color:#64748b;">{formatDateID(m.movement_date)}</div>
                </td>
                <td>
                  <div style="font-weight:700;">{m.stock_item_name}</div>
                  {#if m.reference}<div style="font-size:0.75rem; color:#2563eb;">Ref: {m.reference}</div>{/if}
                </td>
                <td>
                  <span class="badge {m.movement_type === 'IN' ? 'badge-success' : 'badge-danger'}">
                    {m.movement_type === 'IN' ? 'MASUK' : 'KELUAR'}
                  </span>
                  <div style="font-size:0.75rem; color:#64748b; margin-top:3px;">{m.source_type}</div>
                </td>
                <td>
                  {#if m.weighbridge_factory || m.weigh_ticket_number}
                    <div style="font-weight:700; font-size:0.82rem;">{m.weighbridge_factory || 'Timbangan Pabrik'}</div>
                    {#if m.weigh_ticket_number}<div style="font-size:0.74rem; color:#64748b;">Tiket: {m.weigh_ticket_number}</div>{/if}
                    {#if m.gross_weight > 0}
                      <div style="font-size:0.74rem; color:#475569;">
                        Bruto: {m.gross_weight} | Tara: {m.tare_weight} | Netto: {m.net_weight}
                      </div>
                    {/if}
                  {:else}
                    <span style="font-size:0.8rem; color:#64748b;">{m.notes || '-'}</span>
                  {/if}
                </td>
                <td>
                  {#if m.weigh_photo}
                    <img
                      src={m.weigh_photo}
                      alt="Bukti Timbangan"
                      class="weigh-thumb"
                      on:click={() => (zoomImage = { src: m.weigh_photo, title: `Bukti Timbangan — ${m.movement_number}` })}
                    />
                  {:else}
                    <span style="font-size:0.76rem; color:#94a3b8;">Tidak ada</span>
                  {/if}
                </td>
                <td style="text-align:right; font-weight:800; color:{m.movement_type === 'IN' ? '#16a34a' : '#dc2626'};">
                  {m.movement_type === 'IN' ? '+' : '-'}{m.quantity} {m.unit_name}
                </td>
                <td style="text-align:center;">
                  <button class="btn btn-danger btn-sm" on:click={() => deleteMovement(m)}>Hapus</button>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
{:else}
  <div class="grid-2">
    <div class="card">
      <h3 style="margin-top:0;">Tambah Nama Satuan Manual</h3>
      <p style="font-size:0.84rem; color:#64748b; margin-top:0;">
        Tambahkan satuan baru sesuai kebutuhan usaha Anda (misal: <em>Bucket</em>, <em>Dump</em>, <em>Sak</em>, <em>Colt</em>, <em>Tonase Net</em>).
      </p>
      <form on:submit|preventDefault={saveUnit}>
        <div class="form-group">
          <label class="form-label">Nama Satuan</label>
          <input class="input" type="text" placeholder="Contoh: Dump Truk / Sak / Tonase" bind:value={unitForm.name} />
        </div>
        <div class="form-group">
          <label class="form-label">Simbol / Singkatan (Opsional)</label>
          <input class="input" type="text" placeholder="Contoh: DT / Sak / Ton" bind:value={unitForm.symbol} />
        </div>
        <button type="submit" class="btn btn-primary">+ Tambah Satuan</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin-top:0;">Daftar Satuan Tersedia</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama Satuan</th>
              <th>Simbol</th>
              <th>Jenis</th>
              <th style="text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {#each units as u}
              <tr>
                <td style="font-weight:700;">{u.name}</td>
                <td>{u.symbol || u.name}</td>
                <td>
                  <span class="badge {u.is_default ? 'badge-info' : 'badge-neutral'}">
                    {u.is_default ? 'Bawaan' : 'Manual'}
                  </span>
                </td>
                <td style="text-align:center;">
                  {#if !u.is_default}
                    <button class="btn btn-danger btn-sm" on:click={() => deleteUnit(u)}>Hapus</button>
                  {:else}
                    <span style="font-size:0.75rem; color:#94a3b8;">-</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  </div>
{/if}

{#if showItemModal}
  <div class="modal-backdrop">
    <div class="modal-box" style="max-width:560px;">
      <div class="modal-header">
        <h3 class="modal-title">{editingItemId ? 'Edit Barang Stok' : 'Tambah Barang Stok (Koral / Material)'}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showItemModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={saveItem}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Nama Barang / Material</label>
            <input class="input" type="text" placeholder="Contoh: Koral 1/2 / Batu Split / Abu Batu" bind:value={itemForm.name} />
          </div>
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <input class="input" type="text" placeholder="Hasil Stone Crusher" bind:value={itemForm.category} />
          </div>
        </div>
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Satuan Utama</label>
            <select class="select" bind:value={itemForm.unit_name}>
              {#each units as u}
                <option value={u.name}>{u.name}</option>
              {/each}
            </select>
          </div>
          {#if !editingItemId}
            <div class="form-group">
              <label class="form-label">Stok Awal</label>
              <input class="input" type="number" step="any" bind:value={itemForm.current_stock} />
            </div>
          {/if}
          <div class="form-group">
            <label class="form-label">Harga Jual Default (Rp)</label>
            <input class="input" type="number" min="0" step="any" bind:value={itemForm.default_price} />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Catatan</label>
          <input class="input" type="text" placeholder="Keterangan ukuran koral atau lokasi tumpukan..." bind:value={itemForm.notes} />
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showItemModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Barang Stok</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if showMovModal}
  <div class="modal-backdrop">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">
          {movForm.movement_type === 'IN' ? 'Catat Stok Masuk & Upload Bukti Timbangan Pabrik' : 'Catat Stok Keluar Manual'}
        </h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showMovModal = false)}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveMovement}>
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Pilih Barang / Koral</label>
            <select class="select" bind:value={movForm.stock_item_id} on:change={onSelectMovItem}>
              <option value="">-- Pilih Barang --</option>
              {#each items as it}
                <option value={String(it.id)}>{it.name} (Saldo: {it.current_stock} {it.unit_name})</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tanggal</label>
            <input class="input" type="date" bind:value={movForm.movement_date} />
          </div>
          <div class="form-group">
            <label class="form-label">Sumber / Jenis Proses</label>
            <select class="select" bind:value={movForm.source_type}>
              {#if movForm.movement_type === 'IN'}
                <option value="STONE_CRUSHER">Hasil Mesin Penghancur Batu (Stone Crusher)</option>
                <option value="TIMBANGAN_PABRIK">Penimbangan Pabrik Luar</option>
                <option value="PENYESUAIAN">Penyesuaian Stok Masuk</option>
              {:else}
                <option value="MANUAL_OUT">Pengeluaran Manual / Pemakaian</option>
                <option value="SUSUT">Susut / Koreksi Timbangan</option>
              {/if}
            </select>
          </div>
        </div>

        <div class="weigh-panel">
          <div style="font-weight:800; font-size:0.88rem; color:#0369a1; margin-bottom:10px;">
            Data Penimbangan Pabrik &amp; Bukti Foto Timbangan
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Nama Pabrik / Lokasi Timbangan (Manual)</label>
              <input class="input" type="text" placeholder="Contoh: Jembatan Timbang PT Semen / Pabrik X" bind:value={movForm.weighbridge_factory} />
            </div>
            <div class="form-group">
              <label class="form-label">Nomor Tiket / Slip Timbangan</label>
              <input class="input" type="text" placeholder="Contoh: WB-2026-0088" bind:value={movForm.weigh_ticket_number} />
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label class="form-label">Berat Bruto (Opsional)</label>
              <input class="input" type="number" step="any" placeholder="0" bind:value={movForm.gross_weight} on:input={recalcNetWeight} />
            </div>
            <div class="form-group">
              <label class="form-label">Berat Tara (Opsional)</label>
              <input class="input" type="number" step="any" placeholder="0" bind:value={movForm.tare_weight} on:input={recalcNetWeight} />
            </div>
            <div class="form-group">
              <label class="form-label">Jumlah / Netto Masuk</label>
              <input class="input" type="number" min="0.001" step="any" placeholder="Contoh: 12.5" bind:value={movForm.quantity} />
            </div>
            <div class="form-group">
              <label class="form-label">Satuan</label>
              <select class="select" bind:value={movForm.unit_name}>
                {#each units as u}
                  <option value={u.name}>{u.name}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Upload Bukti Foto dari Timbangan Pabrik</label>
            <input class="input" type="file" accept="image/*" bind:this={weighPhotoInput} on:change={handleWeighPhotoChange} />
            {#if weighPhotoPreview}
              <img src={weighPhotoPreview} alt="Preview Timbangan" style="width:100%; max-height:190px; object-fit:cover; border-radius:10px; margin-top:10px; border:1px solid #bae6fd;" />
            {/if}
          </div>
        </div>

        <div class="grid-2" style="margin-top:12px;">
          <div class="form-group">
            <label class="form-label">Referensi / No. Surat Jalan</label>
            <input class="input" type="text" placeholder="Opsional" bind:value={movForm.reference} />
          </div>
          <div class="form-group">
            <label class="form-label">Catatan Tambahan</label>
            <input class="input" type="text" placeholder="Keterangan hasil crusher / timbangan..." bind:value={movForm.notes} />
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showMovModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Catatan Stok</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if zoomImage}
  <div class="modal-backdrop" on:click={() => (zoomImage = null)}>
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
    border-top: 4px solid #2563eb;
  }
  .kpi-box.blue { border-top-color: #0284c7; }
  .kpi-box.green { border-top-color: #16a34a; }
  .kpi-box.red { border-top-color: #dc2626; }
  .kpi-box.amber { border-top-color: #d97706; }

  .kpi-label {
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--text-muted);
    text-transform: uppercase;
  }

  .kpi-val {
    font-size: 1.45rem;
    font-weight: 800;
    margin: 6px 0 3px;
  }

  .kpi-sub {
    font-size: 0.76rem;
    color: var(--text-muted);
  }

  .weigh-panel {
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    border-radius: 12px;
    padding: 14px;
    margin-top: 6px;
  }

  .weigh-thumb {
    width: 58px;
    height: 46px;
    object-fit: cover;
    border-radius: 8px;
    border: 1px solid #cbd5e1;
    cursor: zoom-in;
  }
</style>
