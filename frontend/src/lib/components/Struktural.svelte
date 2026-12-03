<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';

  let members = [];
  let filterType = '';
  let showModal = false;
  let editingId = null;

  let form = createEmpty();

  function createEmpty(type = 'DIREKTUR') {
    return {
      full_name: '',
      position_type: type,
      position_title: type === 'DIREKTUR' ? 'Direktur' : 'Staff Administrasi',
      nip: '',
      phone: '',
      email: '',
      is_active: true,
    };
  }

  onMount(loadMembers);

  async function loadMembers() {
    try {
      members = (await apiFetch(`/api/structural?position_type=${encodeURIComponent(filterType)}`)) || [];
    } catch {
      // handled
    }
  }

  function openNew(type = 'DIREKTUR') {
    editingId = null;
    form = createEmpty(type);
    showModal = true;
  }

  function openEdit(m) {
    editingId = m.id;
    form = {
      full_name: m.full_name,
      position_type: m.position_type,
      position_title: m.position_title,
      nip: m.nip || '',
      phone: m.phone || '',
      email: m.email || '',
      is_active: Boolean(m.is_active),
    };
    showModal = true;
  }

  async function saveMember() {
    if (!form.full_name.trim()) {
      alerts.error('Nama direktur / pegawai wajib diisi.', 'Validasi Struktural');
      return;
    }

    try {
      if (editingId) {
        await apiFetch(`/api/structural/${editingId}`, {
          method: 'PUT',
          body: form,
          notifySuccess: true,
          successTitle: 'Struktural Diperbarui',
        });
      } else {
        await apiFetch('/api/structural', {
          method: 'POST',
          body: form,
          notifySuccess: true,
          successTitle: 'Struktural Ditambahkan',
        });
      }
      showModal = false;
      await loadMembers();
    } catch {
      // handled
    }
  }

  async function deleteMember(m) {
    if (!confirm(`Hapus "${m.full_name}" dari data Struktural?`)) return;
    try {
      await apiFetch(`/api/structural/${m.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'Struktural Dihapus',
      });
      await loadMembers();
    } catch {
      // handled
    }
  }

  $: direkturCount = members.filter((m) => m.position_type === 'DIREKTUR').length;
  $: pegawaiCount = members.filter((m) => m.position_type === 'PEGAWAI').length;
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Struktural — Direktur &amp; Pegawai</h1>
    <p class="page-subtitle">
      Data nama Direktur &amp; Pegawai di sini otomatis terhubung (link) ke pilihan TTD pada Nota, Invoice, Kwitansi, dan seluruh e-Surat.
    </p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-primary" on:click={() => openNew('DIREKTUR')}>+ Tambah Direktur</button>
    <button class="btn btn-success" on:click={() => openNew('PEGAWAI')}>+ Tambah Pegawai</button>
  </div>
</div>

<div class="tabs">
  <button class="tab-btn" class:active={filterType === ''} on:click={() => { filterType = ''; loadMembers(); }}>
    Semua ({members.length})
  </button>
  <button class="tab-btn" class:active={filterType === 'DIREKTUR'} on:click={() => { filterType = 'DIREKTUR'; loadMembers(); }}>
    Direktur ({direkturCount})
  </button>
  <button class="tab-btn" class:active={filterType === 'PEGAWAI'} on:click={() => { filterType = 'PEGAWAI'; loadMembers(); }}>
    Pegawai ({pegawaiCount})
  </button>
</div>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nama Lengkap</th>
          <th>Kategori</th>
          <th>Jabatan (Tampil di TTD)</th>
          <th>Kontak &amp; NIP/NIK</th>
          <th>Status</th>
          <th style="text-align:center;">Aksi</th>
        </tr>
      </thead>
      <tbody>
        {#if members.length === 0}
          <tr><td colspan="6" style="text-align:center; padding:32px; color:#64748b;">Belum ada data Direktur / Pegawai.</td></tr>
        {:else}
          {#each members as m}
            <tr>
              <td style="font-weight:800;">{m.full_name}</td>
              <td>
                <span class="badge {m.position_type === 'DIREKTUR' ? 'badge-info' : 'badge-warning'}">
                  {m.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai'}
                </span>
              </td>
              <td style="font-weight:600;">{m.position_title}</td>
              <td>
                <div style="font-size:0.84rem;">{m.phone || '-'}</div>
                {#if m.nip}<div style="font-size:0.75rem; color:#64748b;">NIP/ID: {m.nip}</div>{/if}
              </td>
              <td>
                <span class="badge {m.is_active ? 'badge-success' : 'badge-neutral'}">
                  {m.is_active ? 'Aktif (Pilihan TTD)' : 'Nonaktif'}
                </span>
              </td>
              <td style="text-align:center;">
                <div style="display:inline-flex; gap:6px;">
                  <button class="btn btn-outline btn-sm" on:click={() => openEdit(m)}>Edit</button>
                  <button class="btn btn-danger btn-sm" on:click={() => deleteMember(m)}>Hapus</button>
                </div>
              </td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>
</div>

{#if showModal}
  <div class="modal-backdrop">
    <div class="modal-box" style="max-width:560px;">
      <div class="modal-header">
        <h3 class="modal-title">{editingId ? 'Edit Data Struktural' : 'Tambah Direktur / Pegawai'}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={saveMember}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Kategori Struktural</label>
            <select
              class="select"
              bind:value={form.position_type}
              on:change={() => {
                if (!editingId) {
                  form.position_title = form.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai';
                }
              }}
            >
              <option value="DIREKTUR">Direktur</option>
              <option value="PEGAWAI">Pegawai</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Jabatan (Tampil di Bawah TTD)</label>
            <input class="input" type="text" placeholder="Direktur Utama / Staff Admin / Teknisi" bind:value={form.position_title} />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Nama Lengkap (Beserta Gelar Jika Ada)</label>
          <input class="input" type="text" placeholder="Contoh: Ir. Rezky Bangga" bind:value={form.full_name} />
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">NIP / ID Pegawai</label>
            <input class="input" type="text" placeholder="Opsional" bind:value={form.nip} />
          </div>
          <div class="form-group">
            <label class="form-label">No. Telepon / WA</label>
            <input class="input" type="text" placeholder="08xxxx" bind:value={form.phone} />
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="input" type="email" placeholder="Opsional" bind:value={form.email} />
          </div>
        </div>

        <label style="display:flex; align-items:center; gap:8px; font-size:0.88rem; font-weight:600; margin-bottom:16px; cursor:pointer;">
          <input type="checkbox" bind:checked={form.is_active} />
          <span>Aktif (muncul sebagai pilihan penandatangan TTD di Dokumen &amp; e-Surat)</span>
        </label>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Data Struktural</button>
        </div>
      </form>
    </div>
  </div>
{/if}
