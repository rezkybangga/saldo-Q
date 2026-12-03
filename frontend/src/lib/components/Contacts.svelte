<script>
  import { onMount, tick } from 'svelte';
  import L from 'leaflet';
  import 'leaflet/dist/leaflet.css';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { extractCoordsFromMapsUrl } from '../utils/format.js';

  let categories = [];
  let contacts = [];
  let selectedCatId = '';
  let search = '';

  let showContactModal = false;
  let showCategoryModal = false;
  let editingId = null;

  let catForm = { name: '', color: '#7c3aed' };

  let form = {
    category_id: '',
    name: '',
    pic_name: '',
    phone: '',
    email: '',
    address: '',
    maps_url: '',
    latitude: '',
    longitude: '',
    notes: '',
  };

  let mapEl;
  let mapInstance = null;
  let marker = null;

  onMount(loadAll);

  async function loadAll() {
    try {
      const [cats, list] = await Promise.all([
        apiFetch('/api/contact-categories'),
        apiFetch(`/api/contacts?category_id=${encodeURIComponent(selectedCatId)}&q=${encodeURIComponent(search)}`),
      ]);
      categories = cats || [];
      contacts = list || [];
      if (!form.category_id && categories.length) {
        form.category_id = categories[0].id;
      }
    } catch {
      // handled
    }
  }

  async function loadContacts() {
    try {
      contacts = (await apiFetch(`/api/contacts?category_id=${encodeURIComponent(selectedCatId)}&q=${encodeURIComponent(search)}`)) || [];
    } catch {
      // handled
    }
  }

  async function openContactModal(contact = null) {
    if (contact) {
      editingId = contact.id;
      form = {
        category_id: contact.category_id,
        name: contact.name,
        pic_name: contact.pic_name || '',
        phone: contact.phone,
        email: contact.email || '',
        address: contact.address,
        maps_url: contact.maps_url || '',
        latitude: contact.latitude ?? '',
        longitude: contact.longitude ?? '',
        notes: contact.notes || '',
      };
    } else {
      editingId = null;
      form = {
        category_id: selectedCatId || (categories[0]?.id ?? ''),
        name: '',
        pic_name: '',
        phone: '',
        email: '',
        address: '',
        maps_url: '',
        latitude: '',
        longitude: '',
        notes: '',
      };
    }
    showContactModal = true;
    await tick();
    initMapPicker();
  }

  function closeContactModal() {
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
      marker = null;
    }
    showContactModal = false;
  }

  function initMapPicker() {
    if (!mapEl) return;
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }
    const defaultLat = form.latitude !== '' && !isNaN(Number(form.latitude)) ? Number(form.latitude) : -6.2088;
    const defaultLng = form.longitude !== '' && !isNaN(Number(form.longitude)) ? Number(form.longitude) : 106.8456;
    const hasCoords = form.latitude !== '' && form.longitude !== '';

    mapInstance = L.map(mapEl).setView([defaultLat, defaultLng], hasCoords ? 15 : 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(mapInstance);

    const pinIcon = L.divIcon({
      className: 'custom-map-pin',
      html: `<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;background:#2563eb;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 4px 10px rgba(0,0,0,0.35);"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 24],
    });

    if (hasCoords) {
      marker = L.marker([defaultLat, defaultLng], { icon: pinIcon }).addTo(mapInstance);
    }

    mapInstance.on('click', (e) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      setCoords(lat, lng, pinIcon);
    });
  }

  function setCoords(lat, lng, customIcon = null) {
    form.latitude = lat;
    form.longitude = lng;
    form.maps_url = `https://www.google.com/maps?q=${lat},${lng}`;
    if (mapInstance) {
      const pinIcon = customIcon || L.divIcon({
        className: 'custom-map-pin',
        html: `<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;background:#2563eb;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 4px 10px rgba(0,0,0,0.35);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 24],
      });
      if (marker) {
        marker.setLatLng([lat, lng]);
      } else {
        marker = L.marker([lat, lng], { icon: pinIcon }).addTo(mapInstance);
      }
      mapInstance.setView([lat, lng], 15);
    }
  }

  function handleMapsUrlInput() {
    const coords = extractCoordsFromMapsUrl(form.maps_url);
    if (coords) {
      setCoords(coords.lat, coords.lng);
      alerts.info(`Koordinat terdeteksi dari link Maps: ${coords.lat}, ${coords.lng}`, 'Maps Terdeteksi');
    }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      alerts.error('Browser tidak mendukung deteksi lokasi GPS.', 'Geolocation Tidak Tersedia');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords(lat, lng);
        alerts.success(`Lokasi saat ini diterapkan (${lat}, ${lng})`, 'Lokasi Ditemukan');
      },
      () => {
        alerts.error('Izin lokasi ditolak atau GPS tidak aktif.', 'Gagal Ambil Lokasi');
      }
    );
  }

  async function saveContact() {
    if (!form.category_id || !form.name.trim() || !form.phone.trim() || !form.address.trim()) {
      alerts.error('Kategori, nama, nomor telepon, dan alamat lengkap wajib diisi.', 'Validasi Relasi');
      return;
    }

    const payload = {
      category_id: Number(form.category_id),
      name: form.name,
      pic_name: form.pic_name,
      phone: form.phone,
      email: form.email,
      address: form.address,
      maps_url: form.maps_url,
      latitude: form.latitude !== '' ? Number(form.latitude) : null,
      longitude: form.longitude !== '' ? Number(form.longitude) : null,
      notes: form.notes,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/contacts/${editingId}`, {
          method: 'PUT',
          body: payload,
          notifySuccess: true,
          successTitle: 'Kontak Diperbarui',
        });
      } else {
        await apiFetch('/api/contacts', {
          method: 'POST',
          body: payload,
          notifySuccess: true,
          successTitle: 'Kontak Disimpan',
        });
      }
      closeContactModal();
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteContact(id, name) {
    if (!confirm(`Hapus data kontak "${name}"?`)) return;
    try {
      await apiFetch(`/api/contacts/${id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Kontak Dihapus',
      });
      await loadAll();
    } catch {
      // handled
    }
  }

  async function saveCategory() {
    if (!catForm.name.trim()) {
      alerts.error('Nama kategori baru wajib diisi.', 'Validasi Kategori');
      return;
    }
    try {
      await apiFetch('/api/contact-categories', {
        method: 'POST',
        body: catForm,
        notifySuccess: true,
        successTitle: 'Kategori Ditambahkan',
      });
      catForm = { name: '', color: '#7c3aed' };
      showCategoryModal = false;
      await loadAll();
    } catch {
      // handled
    }
  }

  async function deleteCategory(cat) {
    if (!confirm(`Hapus kategori "${cat.name}"?`)) return;
    try {
      await apiFetch(`/api/contact-categories/${cat.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Kategori Dihapus',
      });
      if (String(selectedCatId) === String(cat.id)) selectedCatId = '';
      await loadAll();
    } catch {
      // handled
    }
  }

  function getMapsLink(c) {
    if (c.maps_url) return c.maps_url;
    if (c.latitude != null && c.longitude != null) {
      return `https://www.google.com/maps?q=${c.latitude},${c.longitude}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`;
  }
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Data Pelanggan, Vendor &amp; Instansi</h1>
    <p class="page-subtitle">Kelola kategori relasi, alamat lengkap, nomor telepon, dan titik lokasi Google Maps.</p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline" on:click={() => (showCategoryModal = true)}>+ Tambah Kategori Baru</button>
    <button class="btn btn-primary" on:click={() => openContactModal()}>+ Tambah Data Relasi</button>
  </div>
</div>

<div class="tabs">
  <button
    class="tab-btn"
    class:active={selectedCatId === ''}
    on:click={() => { selectedCatId = ''; loadContacts(); }}
  >
    Semua Kategori
  </button>
  {#each categories as cat}
    <div style="display:inline-flex; align-items:center; gap:4px;">
      <button
        class="tab-btn"
        class:active={String(selectedCatId) === String(cat.id)}
        on:click={() => { selectedCatId = cat.id; loadContacts(); }}
      >
        <span class="dot" style="background:{cat.color};"></span>
        {cat.name}
      </button>
      {#if !cat.is_default}
        <button
          class="cat-del"
          title="Hapus kategori {cat.name}"
          on:click={() => deleteCategory(cat)}
        >&times;</button>
      {/if}
    </div>
  {/each}
</div>

<div class="card">
  <div style="display:flex; gap:12px; margin-bottom:16px; flex-wrap:wrap; justify-content:space-between;">
    <input
      class="input"
      style="max-width:340px;"
      type="text"
      placeholder="Cari nama, telepon, PIC, atau alamat..."
      bind:value={search}
      on:input={loadContacts}
    />
    <div style="font-size:0.84rem; color:#64748b; align-self:center;">
      Total ditampilkan: <strong>{contacts.length}</strong> data
    </div>
  </div>

  {#if contacts.length === 0}
    <div style="text-align:center; padding:40px; color:#64748b;">
      Belum ada data relasi pada kategori ini. Klik <strong>+ Tambah Data Relasi</strong> untuk membuat.
    </div>
  {:else}
    <div class="grid-3">
      {#each contacts as c}
        <div class="contact-card">
          <div class="cc-top">
            <span class="cat-pill" style="background:{c.category_color}18; color:{c.category_color}; border:1px solid {c.category_color}44;">
              {c.category_name}
            </span>
            {#if c.latitude != null && c.longitude != null}
              <span class="badge badge-info" title="Koordinat tersimpan">PIN Maps</span>
            {/if}
          </div>
          <h3 class="cc-name">{c.name}</h3>
          {#if c.pic_name}
            <div class="cc-meta">PIC: {c.pic_name}</div>
          {/if}
          <div class="cc-meta">Telp: <strong>{c.phone}</strong></div>
          {#if c.email}
            <div class="cc-meta">Email: {c.email}</div>
          {/if}
          <div class="cc-address">{c.address}</div>
          {#if c.latitude != null && c.longitude != null}
            <div class="cc-coords">Koordinat: {c.latitude}, {c.longitude}</div>
          {/if}

          <div class="cc-actions">
            <a class="btn btn-outline btn-sm" href={getMapsLink(c)} target="_blank" rel="noopener noreferrer">
              Buka Maps
            </a>
            <button class="btn btn-outline btn-sm" on:click={() => openContactModal(c)}>Edit</button>
            <button class="btn btn-danger btn-sm" on:click={() => deleteContact(c.id, c.name)}>Hapus</button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if showContactModal}
  <div class="modal-backdrop">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">{editingId ? 'Edit Data Relasi' : 'Tambah Data Pelanggan / Vendor / Instansi'}</h3>
        <button class="btn btn-outline btn-sm" on:click={closeContactModal}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveContact}>
        <div class="grid-2">
          <div>
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Kategori</label>
                <select class="select" bind:value={form.category_id}>
                  {#each categories as cat}
                    <option value={cat.id}>{cat.name}</option>
                  {/each}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Nomor Telepon / WA</label>
                <input class="input" type="text" placeholder="0812xxxx / 021xxxx" bind:value={form.phone} />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Nama Pelanggan / Vendor / Instansi</label>
              <input class="input" type="text" placeholder="Contoh: PT Maju Jaya / Dinas Pendidikan" bind:value={form.name} />
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Nama PIC / Kontak Person</label>
                <input class="input" type="text" placeholder="Opsional" bind:value={form.pic_name} />
              </div>
              <div class="form-group">
                <label class="form-label">Email</label>
                <input class="input" type="email" placeholder="email@instansi.com" bind:value={form.email} />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Alamat Lengkap</label>
              <textarea class="textarea" rows="3" placeholder="Jl. Raya No. 12, Kecamatan, Kota..." bind:value={form.address}></textarea>
            </div>

            <div class="form-group">
              <label class="form-label">Catatan Tambahan</label>
              <input class="input" type="text" placeholder="Catatan khusus relasi..." bind:value={form.notes} />
            </div>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <label class="form-label" style="margin:0;">Input Lokasi Maps (Klik Peta untuk Pin)</label>
              <button type="button" class="btn btn-outline btn-sm" on:click={useCurrentLocation}>
                Gunakan Lokasi Saya
              </button>
            </div>

            <div bind:this={mapEl} class="map-picker"></div>

            <div class="form-group" style="margin-top:10px;">
              <label class="form-label">Link Google Maps</label>
              <input
                class="input"
                type="text"
                placeholder="Tempel link Google Maps atau klik peta di atas"
                bind:value={form.maps_url}
                on:change={handleMapsUrlInput}
              />
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Latitude</label>
                <input class="input" type="number" step="any" placeholder="-6.2088" bind:value={form.latitude} />
              </div>
              <div class="form-group">
                <label class="form-label">Longitude</label>
                <input class="input" type="number" step="any" placeholder="106.8456" bind:value={form.longitude} />
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:10px;">
          <button type="button" class="btn btn-outline" on:click={closeContactModal}>Batal</button>
          <button type="submit" class="btn btn-primary">{editingId ? 'Simpan Perubahan' : 'Simpan Data Relasi'}</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if showCategoryModal}
  <div class="modal-backdrop">
    <div class="modal-box" style="max-width:440px;">
      <div class="modal-header">
        <h3 class="modal-title">Tambah Kategori Relasi Baru</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showCategoryModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={saveCategory}>
        <div class="form-group">
          <label class="form-label">Nama Kategori Baru</label>
          <input class="input" type="text" placeholder="Contoh: Mitra Proyek / Distributor / Yayasan" bind:value={catForm.name} />
        </div>
        <div class="form-group">
          <label class="form-label">Warna Label Kategori</label>
          <input class="input" style="height:44px; padding:4px;" type="color" bind:value={catForm.color} />
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showCategoryModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Tambah Kategori</button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    margin-right: 4px;
  }

  .cat-del {
    border: none;
    background: #fee2e2;
    color: #b91c1c;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    cursor: pointer;
    font-weight: 800;
  }

  .contact-card {
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .contact-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 12px 24px -10px rgba(15, 23, 42, 0.14);
  }

  .cc-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .cat-pill {
    font-size: 0.74rem;
    font-weight: 800;
    padding: 3px 10px;
    border-radius: 999px;
  }

  .cc-name {
    margin: 4px 0 0;
    font-size: 1.02rem;
    font-weight: 800;
  }

  .cc-meta {
    font-size: 0.82rem;
    color: #334155;
  }

  .cc-address {
    font-size: 0.82rem;
    color: var(--text-muted);
    line-height: 1.45;
  }

  .cc-coords {
    font-size: 0.74rem;
    color: #2563eb;
    font-weight: 600;
  }

  .cc-actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: auto;
    padding-top: 10px;
    border-top: 1px solid #f1f5f9;
  }

  .map-picker {
    width: 100%;
    height: 245px;
    border-radius: 12px;
    border: 1px solid #cbd5e1;
    overflow: hidden;
    z-index: 1;
  }
</style>
