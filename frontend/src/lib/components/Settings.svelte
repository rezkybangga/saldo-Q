<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { companySettings, currentUser } from '../stores/auth.js';

  let form = { ...$companySettings };
  let pwForm = { old_password: '', new_password: '', confirm_password: '' };

  onMount(async () => {
    try {
      const data = await apiFetch('/api/settings');
      if (data) {
        form = data;
        companySettings.set(data);
      }
    } catch {
      // handled
    }
  });

  async function saveSettings() {
    if (!form.company_name?.trim()) {
      alerts.error('Nama usaha / perusahaan wajib diisi.', 'Validasi Pengaturan');
      return;
    }
    try {
      const updated = await apiFetch('/api/settings', {
        method: 'PUT',
        body: form,
        notifySuccess: true,
        successTitle: 'Profil Usaha Disimpan',
      });
      companySettings.set(updated || form);
    } catch {
      // handled
    }
  }

  async function changePassword() {
    if (pwForm.new_password.length < 6) {
      alerts.error('Password baru minimal 6 karakter.', 'Validasi Password');
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      alerts.error('Konfirmasi password baru tidak cocok.', 'Validasi Password');
      return;
    }
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: {
          old_password: pwForm.old_password,
          new_password: pwForm.new_password,
        },
        notifySuccess: true,
        successTitle: 'Password Diperbarui',
      });
      pwForm = { old_password: '', new_password: '', confirm_password: '' };
    } catch {
      // handled
    }
  }
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Pengaturan Usaha &amp; Akun</h1>
    <p class="page-subtitle">Atur kop surat perusahaan untuk Invoice, Nota, Kwitansi, e-Surat, dan keamanan akun.</p>
  </div>
</div>

<div class="grid-2">
  <div class="card">
    <h3 style="margin-top:0;">Profil Usaha &amp; Kop Surat</h3>
    <form on:submit|preventDefault={saveSettings}>
      <div class="form-group">
        <label class="form-label">Nama Perusahaan / Usaha</label>
        <input class="input" type="text" bind:value={form.company_name} />
      </div>
      <div class="form-group">
        <label class="form-label">Tagline / Bidang Usaha</label>
        <input class="input" type="text" bind:value={form.tagline} />
      </div>
      <div class="form-group">
        <label class="form-label">Alamat Lengkap</label>
        <textarea class="textarea" rows="2" bind:value={form.address}></textarea>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Telepon</label>
          <input class="input" type="text" bind:value={form.phone} />
        </div>
        <div class="form-group">
          <label class="form-label">Email</label>
          <input class="input" type="email" bind:value={form.email} />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Kota (Untuk Tanggal Surat)</label>
          <input class="input" type="text" bind:value={form.city} />
        </div>
        <div class="form-group">
          <label class="form-label">NPWP (Opsional)</label>
          <input class="input" type="text" bind:value={form.npwp} />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Nama Pimpinan / Penandatangan</label>
          <input class="input" type="text" bind:value={form.leader_name} />
        </div>
        <div class="form-group">
          <label class="form-label">Jabatan</label>
          <input class="input" type="text" bind:value={form.leader_title} />
        </div>
      </div>
      <div class="grid-3">
        <div class="form-group">
          <label class="form-label">Nama Bank</label>
          <input class="input" type="text" bind:value={form.bank_name} />
        </div>
        <div class="form-group">
          <label class="form-label">No. Rekening</label>
          <input class="input" type="text" bind:value={form.bank_account} />
        </div>
        <div class="form-group">
          <label class="form-label">Atas Nama</label>
          <input class="input" type="text" bind:value={form.bank_holder} />
        </div>
      </div>
      <button type="submit" class="btn btn-primary">Simpan Profil Usaha</button>
    </form>
  </div>

  <div class="card" style="align-self:start;">
    <h3 style="margin-top:0;">Informasi Akun &amp; Password</h3>
    {#if $currentUser}
      <div style="background:#f8fafc; padding:12px; border-radius:10px; margin-bottom:16px; font-size:0.88rem;">
        <div><strong>Nama:</strong> {$currentUser.full_name}</div>
        <div><strong>Username:</strong> {$currentUser.username}</div>
        <div><strong>Email:</strong> {$currentUser.email || '-'}</div>
        <div><strong>Metode Login:</strong> {$currentUser.auth_provider === 'google' ? 'Google (Gmail)' : 'Username & Password'}</div>
      </div>
    {/if}

    <form on:submit|preventDefault={changePassword}>
      <div class="form-group">
        <label class="form-label">Password Lama (kosongkan jika akun baru dari Google)</label>
        <input class="input" type="password" bind:value={pwForm.old_password} />
      </div>
      <div class="form-group">
        <label class="form-label">Password Baru</label>
        <input class="input" type="password" bind:value={pwForm.new_password} />
      </div>
      <div class="form-group">
        <label class="form-label">Konfirmasi Password Baru</label>
        <input class="input" type="password" bind:value={pwForm.confirm_password} />
      </div>
      <button type="submit" class="btn btn-outline">Perbarui Password</button>
    </form>
  </div>
</div>
