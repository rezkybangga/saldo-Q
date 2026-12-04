<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { currentUser } from '../stores/auth.js';

  const MENU_OPTIONS = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'accounting', label: 'Akuntansi & Buku Kas' },
    { id: 'contacts', label: 'Relasi & Maps' },
    { id: 'documents', label: 'Nota, Invoice & Kwitansi' },
    { id: 'gallery', label: 'Gallery Pengerjaan' },
    { id: 'esurat', label: 'e-Surat Digital' },
    { id: 'assets', label: 'Aset Perusahaan' },
    { id: 'stock', label: 'Stok & Timbangan Pabrik' },
    { id: 'fleet', label: 'Monitoring Armada & Driver' },
    { id: 'structural', label: 'Struktural (Direktur & Pegawai)' },
    { id: 'settings', label: 'Pengaturan Usaha' },
  ];

  const ROLE_OPTIONS = [
    { id: 'pegawai', label: 'Pegawai' },
    { id: 'keuangan', label: 'Keuangan' },
    { id: 'operator', label: 'Operator' },
    { id: 'administrator', label: 'Administrator (Akses Penuh)' },
  ];

  let users = [];
  let filterTab = 'ALL'; // ALL | PENDING | ACTIVE | REJECTED
  let showModal = false;
  let editingUser = null;

  let form = createEmptyForm();

  function createEmptyForm() {
    return {
      username: '',
      password: '',
      new_password: '',
      full_name: '',
      email: '',
      role: 'pegawai',
      status: 'ACTIVE',
      allowed_menus: ['dashboard', 'contacts', 'documents', 'gallery', 'esurat'],
    };
  }

  onMount(loadUsers);

  async function loadUsers() {
    try {
      users = (await apiFetch('/api/users')) || [];
    } catch {
      // handled
    }
  }

  function openNewUser() {
    editingUser = null;
    form = createEmptyForm();
    showModal = true;
  }

  function openEditOrVerify(u, forceActive = false) {
    editingUser = u;
    form = {
      username: u.username,
      password: '',
      new_password: '',
      full_name: u.full_name,
      email: u.email || '',
      role: u.role === 'admin' ? 'administrator' : u.role || 'pegawai',
      status: forceActive ? 'ACTIVE' : u.status || 'ACTIVE',
      allowed_menus: Array.isArray(u.allowed_menus) ? [...u.allowed_menus] : ['dashboard'],
    };
    showModal = true;
  }

  function toggleMenu(menuId) {
    if (form.allowed_menus.includes(menuId)) {
      form.allowed_menus = form.allowed_menus.filter((m) => m !== menuId);
    } else {
      form.allowed_menus = [...form.allowed_menus, menuId];
    }
  }

  function setPresetMenus(preset) {
    if (preset === 'all') {
      form.allowed_menus = MENU_OPTIONS.map((m) => m.id);
    } else if (preset === 'pegawai') {
      form.allowed_menus = ['dashboard', 'contacts', 'documents', 'gallery', 'esurat', 'assets', 'stock', 'fleet'];
    } else {
      form.allowed_menus = [];
    }
  }

  async function saveUser() {
    if (!form.full_name.trim()) {
      alerts.error('Nama lengkap wajib diisi.', 'Validasi User');
      return;
    }

    if (!editingUser) {
      if (!form.username.trim() || form.password.length < 6) {
        alerts.error('Username wajib diisi dan password minimal 6 karakter.', 'Validasi User');
        return;
      }
      try {
        await apiFetch('/api/users', {
          method: 'POST',
          body: {
            username: form.username,
            password: form.password,
            full_name: form.full_name,
            email: form.email,
            role: form.role,
            status: form.status,
            allowed_menus: form.allowed_menus,
          },
          notifySuccess: true,
          successTitle: 'User Ditambahkan',
        });
        showModal = false;
        await loadUsers();
      } catch {
        // handled
      }
      return;
    }

    try {
      await apiFetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        body: {
          full_name: form.full_name,
          email: form.email,
          role: form.role,
          status: form.status,
          allowed_menus: form.allowed_menus,
          new_password: form.new_password,
        },
        notifySuccess: true,
        successTitle: form.status === 'ACTIVE' && editingUser.status === 'PENDING' ? 'User Diverifikasi' : 'User Diperbarui',
      });
      showModal = false;
      await loadUsers();
    } catch {
      // handled
    }
  }

  async function quickReject(u) {
    if (!confirm(`Tolak pendaftaran akun "${u.full_name}" (${u.username})?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}/verify`, {
        method: 'POST',
        body: { status: 'REJECTED', role: u.role },
        notifySuccess: true,
        successTitle: 'Pendaftaran Ditolak',
      });
      await loadUsers();
    } catch {
      // handled
    }
  }

  async function deleteUser(u) {
    if (!confirm(`Hapus akun pengguna "${u.full_name}" (@${u.username})?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'User Dihapus',
      });
      await loadUsers();
    } catch {
      // handled
    }
  }

  function menuLabel(id) {
    return MENU_OPTIONS.find((m) => m.id === id)?.label || id;
  }

  $: pendingCount = users.filter((u) => u.status === 'PENDING').length;
  $: filteredUsers = users.filter((u) => (filterTab === 'ALL' ? true : u.status === filterTab));
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Manajemen User &amp; Hak Akses</h1>
    <p class="page-subtitle">Verifikasi pendaftaran user baru, atur role, dan centang menu yang tampil untuk level pegawai.</p>
  </div>
  <button class="btn btn-primary" on:click={openNewUser}>+ Tambah User Baru</button>
</div>

<div class="tabs">
  <button class="tab-btn" class:active={filterTab === 'ALL'} on:click={() => (filterTab = 'ALL')}>
    Semua User ({users.length})
  </button>
  <button class="tab-btn" class:active={filterTab === 'PENDING'} on:click={() => (filterTab = 'PENDING')}>
    Menunggu Verifikasi
    {#if pendingCount > 0}
      <span class="pending-pill">{pendingCount}</span>
    {/if}
  </button>
  <button class="tab-btn" class:active={filterTab === 'ACTIVE'} on:click={() => (filterTab = 'ACTIVE')}>
    Aktif
  </button>
  <button class="tab-btn" class:active={filterTab === 'REJECTED'} on:click={() => (filterTab = 'REJECTED')}>
    Ditolak
  </button>
</div>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Pengguna</th>
          <th>Role</th>
          <th>Status</th>
          <th>Menu yang Tampil</th>
          <th style="text-align:center;">Aksi</th>
        </tr>
      </thead>
      <tbody>
        {#if filteredUsers.length === 0}
          <tr><td colspan="5" style="text-align:center; padding:32px; color:#64748b;">Tidak ada data user pada filter ini.</td></tr>
        {:else}
          {#each filteredUsers as u}
            <tr>
              <td>
                <div style="font-weight:800;">{u.full_name}</div>
                <div style="font-size:0.78rem; color:#64748b;">
                  @{u.username} {u.email ? `• ${u.email}` : ''}
                  <span class="badge badge-neutral" style="margin-left:4px;">{u.auth_provider === 'google' ? 'Google' : 'Local'}</span>
                </div>
              </td>
              <td>
                <span class="badge {u.role === 'administrator' ? 'badge-info' : 'badge-warning'}" style="text-transform:capitalize;">
                  {u.role}
                </span>
              </td>
              <td>
                {#if u.status === 'ACTIVE'}
                  <span class="badge badge-success">AKTIF</span>
                {:else if u.status === 'PENDING'}
                  <span class="badge badge-warning">MENUNGGU VERIFIKASI</span>
                {:else}
                  <span class="badge badge-danger">DITOLAK</span>
                {/if}
              </td>
              <td>
                {#if u.role === 'administrator'}
                  <span style="font-size:0.8rem; font-weight:700; color:#1d4ed8;">Semua Menu (Administrator)</span>
                {:else if (u.allowed_menus || []).length === 0}
                  <span style="font-size:0.8rem; color:#dc2626;">Belum ada menu dicentang</span>
                {:else}
                  <div style="display:flex; flex-wrap:wrap; gap:4px;">
                    {#each u.allowed_menus as mid}
                      <span class="menu-chip">{menuLabel(mid)}</span>
                    {/each}
                  </div>
                {/if}
              </td>
              <td style="text-align:center;">
                <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                  {#if u.status === 'PENDING'}
                    <button class="btn btn-success btn-sm" on:click={() => openEditOrVerify(u, true)}>
                      Verifikasi &amp; Atur Menu
                    </button>
                    <button class="btn btn-danger btn-sm" on:click={() => quickReject(u)}>Tolak</button>
                  {:else}
                    <button class="btn btn-outline btn-sm" on:click={() => openEditOrVerify(u, false)}>
                      Edit Role &amp; Menu
                    </button>
                  {/if}
                  {#if $currentUser?.id !== u.id}
                    <button class="btn btn-danger btn-sm" on:click={() => deleteUser(u)}>Hapus</button>
                  {/if}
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
    <div class="modal-box">
      <div class="modal-header">
        <h3 class="modal-title">
          {#if !editingUser}
            Tambah Pengguna Baru
          {:else if editingUser.status === 'PENDING'}
            Verifikasi User Baru: {editingUser.full_name}
          {:else}
            Edit Hak Akses &amp; Menu: {editingUser.full_name}
          {/if}
        </h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showModal = false)}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveUser}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Nama Lengkap</label>
            <input class="input" type="text" bind:value={form.full_name} />
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="input" type="email" bind:value={form.email} />
          </div>
        </div>

        {#if !editingUser}
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Username</label>
              <input class="input" type="text" bind:value={form.username} />
            </div>
            <div class="form-group">
              <label class="form-label">Password</label>
              <input class="input" type="password" placeholder="Min. 6 karakter" bind:value={form.password} />
            </div>
          </div>
        {:else}
          <div class="form-group">
            <label class="form-label">Reset Password Baru (Opsional, kosongkan jika tidak diubah)</label>
            <input class="input" type="password" placeholder="Min. 6 karakter" bind:value={form.new_password} />
          </div>
        {/if}

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Role Pengguna</label>
            <select class="select" bind:value={form.role}>
              {#each ROLE_OPTIONS as r}
                <option value={r.id}>{r.label}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status Verifikasi</label>
            <select class="select" bind:value={form.status}>
              <option value="ACTIVE">AKTIF (Disetujui)</option>
              <option value="PENDING">PENDING (Menunggu Verifikasi)</option>
              <option value="REJECTED">DITOLAK</option>
            </select>
          </div>
        </div>

        {#if form.role !== 'administrator'}
          <div class="menu-perm-box">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              <strong style="font-size:0.9rem;">Centang Menu yang Tampil di Sidebar ({form.role}):</strong>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" on:click={() => setPresetMenus('all')}>Pilih Semua</button>
                <button type="button" class="btn btn-outline btn-sm" on:click={() => setPresetMenus('pegawai')}>Standar Pegawai</button>
                <button type="button" class="btn btn-outline btn-sm" on:click={() => setPresetMenus('none')}>Kosongkan</button>
              </div>
            </div>

            <div class="perm-grid">
              {#each MENU_OPTIONS as opt}
                <label class="perm-item" class:checked={form.allowed_menus.includes(opt.id)}>
                  <input
                    type="checkbox"
                    checked={form.allowed_menus.includes(opt.id)}
                    on:change={() => toggleMenu(opt.id)}
                  />
                  <span>{opt.label}</span>
                </label>
              {/each}
            </div>
          </div>
        {:else}
          <div style="background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; padding:12px; border-radius:10px; font-size:0.86rem; margin-bottom:14px;">
            Role <strong>Administrator</strong> otomatis memiliki akses penuh ke seluruh menu termasuk Manajemen User dan Struktural.
          </div>
        {/if}

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:12px;">
          <button type="button" class="btn btn-outline" on:click={() => (showModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">
            {editingUser?.status === 'PENDING' && form.status === 'ACTIVE' ? 'Verifikasi & Aktifkan' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}

<style>
  .pending-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    margin-left: 6px;
    border-radius: 999px;
    background: #dc2626;
    color: #fff;
    font-size: 0.72rem;
    font-weight: 800;
  }

  .menu-chip {
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    color: #334155;
    font-size: 0.72rem;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 999px;
  }

  .menu-perm-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 14px;
    margin-bottom: 14px;
  }

  .perm-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .perm-item {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 11px;
    border-radius: 10px;
    border: 1px solid #cbd5e1;
    background: #fff;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.16s ease;
  }

  .perm-item.checked {
    border-color: #2563eb;
    background: #eff6ff;
    color: #1e40af;
  }

  @media (max-width: 640px) {
    .perm-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
