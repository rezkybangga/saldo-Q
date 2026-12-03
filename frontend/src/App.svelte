<script>
  import { onMount } from 'svelte';
  import { apiFetch } from './lib/api.js';
  import { alerts } from './lib/stores/alert.js';
  import { currentUser, authChecked, companySettings } from './lib/stores/auth.js';

  import AlertToast from './lib/components/AlertToast.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import Login from './lib/components/Login.svelte';
  import Dashboard from './lib/components/Dashboard.svelte';
  import Accounting from './lib/components/Accounting.svelte';
  import Contacts from './lib/components/Contacts.svelte';
  import Documents from './lib/components/Documents.svelte';
  import Gallery from './lib/components/Gallery.svelte';
  import ESurat from './lib/components/ESurat.svelte';
  import Settings from './lib/components/Settings.svelte';

  let activePage = 'dashboard';
  let sidebarCollapsed = false;
  let mobileMenuOpen = false;

  onMount(async () => {
    const params = new URLSearchParams(window.location.search);
    const authStatus = params.get('auth');
    const authError = params.get('auth_error');

    if (authError) {
      alerts.error(authError, 'Login Google Gagal');
      window.history.replaceState({}, '', window.location.pathname);
    }

    try {
      const user = await apiFetch('/api/auth/me', { notifyError: false });
      currentUser.set(user);
      if (authStatus === 'google_success') {
        alerts.success(`Selamat datang, ${user.full_name || user.username}!`, 'Login Google Berhasil');
        window.history.replaceState({}, '', window.location.pathname);
      }
      await loadCompanySettings();
    } catch {
      currentUser.set(null);
    } finally {
      authChecked.set(true);
    }
  });

  async function loadCompanySettings() {
    try {
      const s = await apiFetch('/api/settings', { notifyError: false });
      if (s) companySettings.set(s);
    } catch {
      // ignore
    }
  }

  async function handleAuthenticated() {
    await loadCompanySettings();
    activePage = 'dashboard';
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        notifySuccess: true,
        successTitle: 'Logout Berhasil',
      });
    } finally {
      currentUser.set(null);
      activePage = 'dashboard';
    }
  }
</script>

<AlertToast />

{#if !$authChecked}
  <div style="min-height:100vh; display:flex; align-items:center; justify-content:center; color:#475569; font-weight:700;">
    Memuat Saldo-Q...
  </div>
{:else if !$currentUser}
  <Login on:authenticated={handleAuthenticated} />
{:else}
  <div class="app-shell">
    <button
      class="mobile-toggle no-print"
      on:click={() => (mobileMenuOpen = !mobileMenuOpen)}
      aria-label="Buka Menu Sidebar"
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>

    <Sidebar
      bind:activePage
      bind:collapsed={sidebarCollapsed}
      bind:mobileOpen={mobileMenuOpen}
      on:navigate={(e) => (activePage = e.detail)}
      on:logout={handleLogout}
    />

    <main class="main-area">
      {#if activePage === 'dashboard'}
        <Dashboard on:navigate={(e) => (activePage = e.detail)} />
      {:else if activePage === 'accounting'}
        <Accounting />
      {:else if activePage === 'contacts'}
        <Contacts />
      {:else if activePage === 'documents'}
        <Documents />
      {:else if activePage === 'gallery'}
        <Gallery />
      {:else if activePage === 'esurat'}
        <ESurat />
      {:else if activePage === 'settings'}
        <Settings />
      {/if}
    </main>
  </div>
{/if}
