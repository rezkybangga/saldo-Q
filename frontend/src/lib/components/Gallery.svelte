<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { formatDateID, todayISO } from '../utils/format.js';

  let photos = [];
  let contacts = [];
  let search = '';
  let filterContactId = '';

  let showUploadModal = false;
  let selectedPhoto = null;
  let editingPhoto = false;

  let fileInput;
  let previewUrl = '';
  let form = {
    title: '',
    description: '',
    work_date: todayISO(),
    location: '',
    contact_id: '',
  };

  let editForm = {
    id: null,
    title: '',
    description: '',
    work_date: '',
    location: '',
    contact_id: '',
  };

  onMount(loadAll);

  async function loadAll() {
    try {
      const [gData, cData] = await Promise.all([
        apiFetch(`/api/gallery?q=${encodeURIComponent(search)}&contact_id=${encodeURIComponent(filterContactId)}`),
        apiFetch('/api/contacts'),
      ]);
      photos = gData || [];
      contacts = cData || [];
    } catch {
      // handled
    }
  }

  async function loadPhotos() {
    try {
      photos = (await apiFetch(`/api/gallery?q=${encodeURIComponent(search)}&contact_id=${encodeURIComponent(filterContactId)}`)) || [];
    } catch {
      // handled
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) {
      previewUrl = '';
      return;
    }
    previewUrl = URL.createObjectURL(file);
  }

  function openUpload() {
    form = {
      title: '',
      description: '',
      work_date: todayISO(),
      location: '',
      contact_id: '',
    };
    previewUrl = '';
    showUploadModal = true;
  }

  async function uploadPhoto() {
    const file = fileInput?.files?.[0];
    if (!file) {
      alerts.error('Pilih file foto bukti pengerjaan terlebih dahulu.', 'Validasi Upload');
      return;
    }
    if (!form.title.trim() || !form.description.trim()) {
      alerts.error('Judul dan keterangan deskripsi pengerjaan wajib diisi.', 'Validasi Upload');
      return;
    }

    const fd = new FormData();
    fd.append('photo', file);
    fd.append('title', form.title);
    fd.append('description', form.description);
    fd.append('work_date', form.work_date);
    fd.append('location', form.location);
    if (form.contact_id) fd.append('contact_id', String(form.contact_id));

    try {
      await apiFetch('/api/gallery', {
        method: 'POST',
        body: fd,
        isFormData: true,
        notifySuccess: true,
        successTitle: 'Foto Diunggah',
      });
      showUploadModal = false;
      await loadPhotos();
    } catch {
      // handled
    }
  }

  function openLightbox(photo) {
    selectedPhoto = photo;
    editingPhoto = false;
    editForm = {
      id: photo.id,
      title: photo.title,
      description: photo.description,
      work_date: photo.work_date,
      location: photo.location || '',
      contact_id: photo.contact_id || '',
    };
  }

  async function savePhotoEdit() {
    if (!editForm.title.trim() || !editForm.description.trim()) {
      alerts.error('Judul dan deskripsi foto tidak boleh kosong.', 'Validasi Gallery');
      return;
    }
    try {
      await apiFetch(`/api/gallery/${editForm.id}`, {
        method: 'PUT',
        body: {
          title: editForm.title,
          description: editForm.description,
          work_date: editForm.work_date,
          location: editForm.location,
          contact_id: editForm.contact_id ? Number(editForm.contact_id) : null,
        },
        notifySuccess: true,
        successTitle: 'Deskripsi Diperbarui',
      });
      editingPhoto = false;
      await loadPhotos();
      selectedPhoto = photos.find((p) => p.id === editForm.id) || null;
    } catch {
      // handled
    }
  }

  async function deletePhoto(photo) {
    if (!confirm(`Hapus foto bukti pengerjaan "${photo.title}"?`)) return;
    try {
      await apiFetch(`/api/gallery/${photo.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Foto Dihapus',
      });
      selectedPhoto = null;
      await loadPhotos();
    } catch {
      // handled
    }
  }
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Gallery Bukti Pengerjaan</h1>
    <p class="page-subtitle">Dokumentasi foto hasil pekerjaan lengkap dengan tanggal, lokasi, dan keterangan deskripsi.</p>
  </div>
  <button class="btn btn-primary" on:click={openUpload}>+ Upload Foto Pengerjaan</button>
</div>

<div class="card">
  <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:18px;">
    <input
      class="input"
      style="max-width:300px;"
      type="text"
      placeholder="Cari judul, deskripsi, lokasi..."
      bind:value={search}
      on:input={loadPhotos}
    />
    <select class="select" style="max-width:260px;" bind:value={filterContactId} on:change={loadPhotos}>
      <option value="">Semua Relasi / Proyek</option>
      {#each contacts as c}
        <option value={c.id}>[{c.category_name}] {c.name}</option>
      {/each}
    </select>
  </div>

  {#if photos.length === 0}
    <div style="text-align:center; padding:44px; color:#64748b;">
      Belum ada foto bukti pengerjaan. Klik <strong>+ Upload Foto Pengerjaan</strong> untuk menyimpan dokumentasi.
    </div>
  {:else}
    <div class="gallery-grid">
      {#each photos as p}
        <div class="photo-card" on:click={() => openLightbox(p)} role="button" tabindex="0" on:keydown={(e) => e.key === 'Enter' && openLightbox(p)}>
          <div class="photo-thumb-wrap">
            <img class="photo-thumb" src={p.file_path} alt={p.title} loading="lazy" />
            <span class="photo-date-badge">{formatDateID(p.work_date)}</span>
          </div>
          <div class="photo-body">
            {#if p.contact_name}
              <div class="photo-client">{p.contact_name}</div>
            {/if}
            <h3 class="photo-title">{p.title}</h3>
            <p class="photo-desc">{p.description}</p>
            {#if p.location}
              <div class="photo-loc">Lokasi: {p.location}</div>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if showUploadModal}
  <div class="modal-backdrop">
    <div class="modal-box">
      <div class="modal-header">
        <h3 class="modal-title">Upload Bukti Foto Pengerjaan</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showUploadModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={uploadPhoto}>
        <div class="form-group">
          <label class="form-label">Pilih File Foto (.jpg, .png, .webp)</label>
          <input class="input" type="file" accept="image/*" bind:this={fileInput} on:change={handleFileChange} />
        </div>

        {#if previewUrl}
          <div style="margin-bottom:14px;">
            <img src={previewUrl} alt="Preview" style="width:100%; max-height:220px; object-fit:cover; border-radius:12px; border:1px solid #e2e8f0;" />
          </div>
        {/if}

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Judul Pengerjaan</label>
            <input class="input" type="text" placeholder="Contoh: Pemasangan CCTV Gudang B" bind:value={form.title} />
          </div>
          <div class="form-group">
            <label class="form-label">Tanggal Pengerjaan</label>
            <input class="input" type="date" bind:value={form.work_date} />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Pelanggan / Instansi Terkait (Opsional)</label>
            <select class="select" bind:value={form.contact_id}>
              <option value="">-- Tidak terkait kontak --</option>
              {#each contacts as c}
                <option value={c.id}>[{c.category_name}] {c.name}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Lokasi Pengerjaan</label>
            <input class="input" type="text" placeholder="Contoh: Surabaya / Gedung Utama" bind:value={form.location} />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Keterangan / Deskripsi Foto Pengerjaan</label>
          <textarea class="textarea" rows="4" placeholder="Jelaskan detail pengerjaan, kondisi sebelum/sesudah, atau catatan teknisi..." bind:value={form.description}></textarea>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showUploadModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan ke Gallery</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if selectedPhoto}
  <div class="modal-backdrop">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">{selectedPhoto.title}</h3>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-outline btn-sm" on:click={() => (editingPhoto = !editingPhoto)}>
            {editingPhoto ? 'Batal Edit' : 'Edit Deskripsi'}
          </button>
          <button class="btn btn-danger btn-sm" on:click={() => deletePhoto(selectedPhoto)}>Hapus Foto</button>
          <button class="btn btn-outline btn-sm" on:click={() => (selectedPhoto = null)}>Tutup</button>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <img
            src={selectedPhoto.file_path}
            alt={selectedPhoto.title}
            style="width:100%; max-height:460px; object-fit:contain; background:#0f172a; border-radius:12px;"
          />
        </div>
        <div>
          {#if editingPhoto}
            <form on:submit|preventDefault={savePhotoEdit}>
              <div class="form-group">
                <label class="form-label">Judul</label>
                <input class="input" type="text" bind:value={editForm.title} />
              </div>
              <div class="form-group">
                <label class="form-label">Tanggal</label>
                <input class="input" type="date" bind:value={editForm.work_date} />
              </div>
              <div class="form-group">
                <label class="form-label">Lokasi</label>
                <input class="input" type="text" bind:value={editForm.location} />
              </div>
              <div class="form-group">
                <label class="form-label">Relasi</label>
                <select class="select" bind:value={editForm.contact_id}>
                  <option value="">-- Tidak ada --</option>
                  {#each contacts as c}
                    <option value={c.id}>{c.name}</option>
                  {/each}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Keterangan / Deskripsi Foto</label>
                <textarea class="textarea" rows="5" bind:value={editForm.description}></textarea>
              </div>
              <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
            </form>
          {:else}
            <div style="display:flex; flex-direction:column; gap:12px;">
              <div>
                <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase;">Tanggal Pengerjaan</div>
                <div style="font-weight:700;">{formatDateID(selectedPhoto.work_date)}</div>
              </div>
              {#if selectedPhoto.contact_name}
                <div>
                  <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase;">Pelanggan / Instansi</div>
                  <div style="font-weight:700; color:#2563eb;">{selectedPhoto.contact_name}</div>
                </div>
              {/if}
              {#if selectedPhoto.location}
                <div>
                  <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase;">Lokasi</div>
                  <div>{selectedPhoto.location}</div>
                </div>
              {/if}
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px;">
                <div style="font-size:0.75rem; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:6px;">
                  Keterangan / Deskripsi Pengerjaan
                </div>
                <div style="white-space:pre-line; line-height:1.55; color:#1e293b;">
                  {selectedPhoto.description}
                </div>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .gallery-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 18px;
  }

  .photo-card {
    border: 1px solid var(--border);
    border-radius: 14px;
    overflow: hidden;
    background: #fff;
    cursor: pointer;
    transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.22s ease;
  }

  .photo-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 16px 30px -10px rgba(15, 23, 42, 0.18);
  }

  .photo-thumb-wrap {
    position: relative;
    height: 185px;
    background: #0f172a;
    overflow: hidden;
  }

  .photo-thumb {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.35s ease;
  }

  .photo-card:hover .photo-thumb {
    transform: scale(1.06);
  }

  .photo-date-badge {
    position: absolute;
    bottom: 10px;
    left: 10px;
    background: rgba(15, 23, 42, 0.8);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 4px 9px;
    border-radius: 8px;
  }

  .photo-body {
    padding: 14px;
  }

  .photo-client {
    font-size: 0.74rem;
    font-weight: 700;
    color: #2563eb;
    margin-bottom: 3px;
  }

  .photo-title {
    margin: 0 0 6px;
    font-size: 0.96rem;
    font-weight: 800;
  }

  .photo-desc {
    margin: 0;
    font-size: 0.82rem;
    color: #475569;
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .photo-loc {
    margin-top: 8px;
    font-size: 0.75rem;
    color: #64748b;
    font-weight: 600;
  }
</style>
