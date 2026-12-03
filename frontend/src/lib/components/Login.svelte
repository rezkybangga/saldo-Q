<script>
  import { onMount, createEventDispatcher } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { currentUser } from '../stores/auth.js';

  const dispatch = createEventDispatcher();

  let mode = 'login'; // 'login' | 'register'
  let username = '';
  let password = '';
  let fullName = '';
  let email = '';
  let loading = false;
  let googleEnabled = false;

  onMount(async () => {
    try {
      const data = await apiFetch('/api/auth/providers', { notifyError: false });
      googleEnabled = Boolean(data?.google_enabled);
    } catch {
      googleEnabled = false;
    }
  });

  async function handleSubmit() {
    if (!username.trim() || !password) {
      alerts.error('Username dan password wajib diisi.', 'Validasi Login');
      return;
    }

    loading = true;
    try {
      if (mode === 'login') {
        const user = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { username, password },
          notifySuccess: true,
          successTitle: 'Login Berhasil',
          errorTitle: 'Login Gagal',
        });
        currentUser.set(user);
        dispatch('authenticated', user);
      } else {
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: { username, password, full_name: fullName, email },
          notifySuccess: true,
          successTitle: 'Pendaftaran Berhasil',
          errorTitle: 'Pendaftaran Gagal',
        });
        mode = 'login';
        password = '';
      }
    } catch {
      // alert shown by apiFetch
    } finally {
      loading = false;
    }
  }

  function loginWithGoogle() {
    if (!googleEnabled) {
      alerts.error(
        'Google OAuth belum dikonfigurasi di server. Isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di file .env terlebih dahulu.',
        'Google Gmail Login Belum Aktif'
      );
      return;
    }
    window.location.href = '/api/auth/google/login';
  }
</script>

<div class="login-page">
  <div class="login-backdrop"></div>

  <div class="login-card">
    <div class="login-brand">
      <div class="logo-box">SQ</div>
      <div>
        <h1>Saldo-Q</h1>
        <p>Sistem Akuntansi, Relasi, Dokumen, Gallery &amp; e-Surat</p>
      </div>
    </div>

    <div class="mode-switch">
      <button
        type="button"
        class:active={mode === 'login'}
        on:click={() => (mode = 'login')}
      >
        Masuk Akun
      </button>
      <button
        type="button"
        class:active={mode === 'register'}
        on:click={() => (mode = 'register')}
      >
        Daftar Baru
      </button>
    </div>

    <form on:submit|preventDefault={handleSubmit}>
      {#if mode === 'register'}
        <div class="form-group">
          <label class="form-label" for="full-name">Nama Lengkap</label>
          <input
            id="full-name"
            class="input"
            type="text"
            placeholder="Contoh: Budi Santoso"
            bind:value={fullName}
          />
        </div>
        <div class="form-group">
          <label class="form-label" for="email">Email (Opsional)</label>
          <input
            id="email"
            class="input"
            type="email"
            placeholder="nama@gmail.com"
            bind:value={email}
          />
        </div>
      {/if}

      <div class="form-group">
        <label class="form-label" for="username">Username {mode === 'login' ? 'atau Email' : ''}</label>
        <input
          id="username"
          class="input"
          type="text"
          placeholder="Masukkan username"
          bind:value={username}
          autocomplete="username"
        />
      </div>

      <div class="form-group">
        <label class="form-label" for="password">Password</label>
        <input
          id="password"
          class="input"
          type="password"
          placeholder="Masukkan password"
          bind:value={password}
          autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
      </div>

      <button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
        {#if loading}
          Memproses...
        {:else if mode === 'login'}
          Masuk Sekarang
        {:else}
          Buat Akun Baru
        {/if}
      </button>
    </form>

    <div class="divider"><span>atau masuk lebih cepat</span></div>

    <button type="button" class="google-btn" on:click={loginWithGoogle}>
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path fill="#EA4335" d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.19 14.97 0 12 0 7.31 0 3.25 2.69 1.27 6.61l3.66 2.84C5.8 6.84 8.65 5 12 5z"/>
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.16-2 3.71-4.94 3.71-8.7z"/>
        <path fill="#FBBC05" d="M4.93 14.55A7.18 7.18 0 014.55 12c0-.88.15-1.74.38-2.55L1.27 6.61A11.97 11.97 0 000 12c0 1.94.46 3.77 1.27 5.39l3.66-2.84z"/>
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.35 0-6.2-1.84-7.07-4.82l-3.66 2.84C3.25 21.31 7.31 24 12 24z"/>
      </svg>
      <span>Masuk dengan Google (Gmail)</span>
      {#if !googleEnabled}
        <span class="oauth-pill">Setup .env</span>
      {/if}
    </button>

    <div class="demo-hint">
      Akun bawaan: <strong>admin</strong> / <strong>admin123</strong>
    </div>
  </div>
</div>

<style>
  .login-page {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: radial-gradient(circle at top left, #1e3a8a, #0f172a 58%, #020617);
    position: relative;
    overflow: hidden;
  }

  .login-backdrop {
    position: absolute;
    width: 560px;
    height: 560px;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(59, 130, 246, 0.25), transparent 70%);
    top: -160px;
    right: -120px;
    pointer-events: none;
  }

  .login-card {
    position: relative;
    width: 100%;
    max-width: 430px;
    background: rgba(255, 255, 255, 0.98);
    border-radius: 22px;
    padding: 30px;
    box-shadow: 0 30px 70px rgba(0, 0, 0, 0.35);
    animation: pop 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  @keyframes pop {
    from { opacity: 0; transform: translateY(14px) scale(0.96); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }

  .login-brand {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 22px;
  }

  .logo-box {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: linear-gradient(135deg, #2563eb, #4f46e5);
    color: #fff;
    font-weight: 800;
    font-size: 1.2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 10px 22px rgba(37, 99, 235, 0.32);
  }

  .login-brand h1 {
    margin: 0;
    font-size: 1.4rem;
    font-weight: 800;
    color: #0f172a;
  }

  .login-brand p {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: #64748b;
  }

  .mode-switch {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    padding: 4px;
    background: #f1f5f9;
    border-radius: 12px;
    margin-bottom: 18px;
  }

  .mode-switch button {
    padding: 8px;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: #64748b;
    font-weight: 700;
    font-size: 0.85rem;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .mode-switch button.active {
    background: #fff;
    color: #0f172a;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
  }

  .submit-btn {
    width: 100%;
    padding: 11px;
    font-size: 0.95rem;
  }

  .divider {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 18px 0;
    color: #94a3b8;
    font-size: 0.78rem;
  }

  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: #e2e8f0;
  }

  .google-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 11px 14px;
    border-radius: 11px;
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #1e293b;
    font-weight: 700;
    font-size: 0.88rem;
    cursor: pointer;
    transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, background 0.2s ease;
  }

  .google-btn:hover {
    background: #f8fafc;
    transform: translateY(-2px);
    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.08);
  }

  .google-btn:active {
    transform: scale(0.97);
  }

  .oauth-pill {
    font-size: 0.68rem;
    padding: 2px 7px;
    border-radius: 999px;
    background: #fef3c7;
    color: #92400e;
  }

  .demo-hint {
    margin-top: 16px;
    text-align: center;
    font-size: 0.78rem;
    color: #64748b;
    background: #f8fafc;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px dashed #cbd5e1;
  }
</style>
