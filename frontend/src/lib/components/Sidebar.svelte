<script>
  import { createEventDispatcher } from 'svelte';
  import { currentUser } from '../stores/auth.js';

  export let activePage = 'dashboard';
  export let collapsed = false;
  export let mobileOpen = false;

  const dispatch = createEventDispatcher();

  let touchedId = null;

  const allMenus = [
    { id: 'dashboard', label: 'Dashboard', desc: 'Ringkasan Bisnis', icon: 'dashboard' },
    { id: 'accounting', label: 'Akuntansi', desc: 'Jurnal, Kas & Laba Rugi', icon: 'accounting' },
    { id: 'contacts', label: 'Relasi & Maps', desc: 'Pelanggan, Vendor, Instansi', icon: 'contacts' },
    { id: 'documents', label: 'Nota, Invoice & Kwitansi', desc: 'Dokumen & Tagihan', icon: 'documents' },
    { id: 'gallery', label: 'Gallery Pengerjaan', desc: 'Bukti Foto & Deskripsi', icon: 'gallery' },
    { id: 'esurat', label: 'e-Surat', desc: 'Jalan, Penawaran, Kerjasama', icon: 'esurat' },
    { id: 'assets', label: 'Aset Perusahaan', desc: 'Nilai, Spesifikasi & Surat', icon: 'assets' },
    { id: 'stock', label: 'Stok & Timbangan', desc: 'Koral, Satuan & Foto Timbang', icon: 'stock' },
    { id: 'fleet', label: 'Monitoring Armada', desc: 'Status Truk NOPOL & Driver', icon: 'fleet' },
    { id: 'structural', label: 'Struktural', desc: 'Direktur & Data Pegawai', icon: 'structural' },
    { id: 'users', label: 'Manajemen User', desc: 'Verifikasi & Hak Akses', icon: 'users', adminOnly: true },
    { id: 'settings', label: 'Pengaturan Usaha', desc: 'Kop Surat & Akun', icon: 'settings' },
  ];

  $: isAdministrator = $currentUser?.role === 'administrator' || $currentUser?.role === 'admin';
  $: allowedSet = new Set($currentUser?.allowed_menus || []);
  $: menus = allMenus.filter((m) => {
    if (isAdministrator) return true;
    if (m.adminOnly) return false;
    return allowedSet.has(m.id);
  });

  function selectMenu(id) {
    touchedId = id;
    setTimeout(() => {
      if (touchedId === id) touchedId = null;
    }, 420);
    dispatch('navigate', id);
    mobileOpen = false;
  }

  function handleTouchStart(id) {
    touchedId = id;
  }
</script>

{#if mobileOpen}
  <div class="sidebar-overlay" on:click={() => (mobileOpen = false)} aria-hidden="true"></div>
{/if}

<aside class="sidebar-container" class:collapsed class:mobile-open={mobileOpen}>
  <div class="sidebar-top">
    <div class="brand-text-only">
      {#if !collapsed}
        <div class="brand-title">APP CV TELAGA ARTA BARAKA</div>
        <div class="brand-accent-bar"></div>
      {:else}
        <div class="brand-title-compact">TAB</div>
      {/if}
    </div>

    <button
      class="collapse-btn"
      on:click={() => (collapsed = !collapsed)}
      title={collapsed ? 'Perluas Sidebar' : 'Ciutkan Sidebar'}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        {#if collapsed}
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        {:else}
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        {/if}
      </svg>
    </button>
  </div>

  <nav class="sidebar-nav" aria-label="Menu Utama">
    {#each menus as m (m.id)}
      <button
        type="button"
        class="menu-item"
        class:active={activePage === m.id}
        class:touched={touchedId === m.id}
        on:click={() => selectMenu(m.id)}
        on:touchstart={() => handleTouchStart(m.id)}
        title={collapsed ? m.label : ''}
      >
        <span class="menu-glow"></span>
        <span class="menu-indicator"></span>
        <span class="menu-icon">
          {#if m.icon === 'dashboard'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <rect x="3" y="3" width="7" height="9" rx="2" />
              <rect x="14" y="3" width="7" height="5" rx="2" />
              <rect x="14" y="12" width="7" height="9" rx="2" />
              <rect x="3" y="16" width="7" height="5" rx="2" />
            </svg>
          {:else if m.icon === 'accounting'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 7V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2v-2" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a2 2 0 012-2h4v4h-4a2 2 0 01-2-2z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 9h6M7 13h4" />
            </svg>
          {:else if m.icon === 'contacts'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 21s-6-5.33-6-10a6 6 0 1112 0c0 4.67-6 10-6 10z" />
              <circle cx="12" cy="11" r="2.2" />
            </svg>
          {:else if m.icon === 'documents'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 3h14a1 1 0 011 1v17l-3-2-2.5 2L12 19l-2.5 2L7 19l-3 2V4a1 1 0 011-1z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 8h8M8 12h8M8 16h5" />
            </svg>
          {:else if m.icon === 'gallery'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <circle cx="8.5" cy="9.5" r="1.5" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 15l-4.5-4.5a1.8 1.8 0 00-2.5 0L7 17.5" />
            </svg>
          {:else if m.icon === 'esurat'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M3.5 7l8.5 6 8.5-6" />
            </svg>
          {:else if m.icon === 'assets'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
            </svg>
          {:else if m.icon === 'stock'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 17l5-5 4 4 9-9" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 20H3v-2" />
              <circle cx="8" cy="12" r="1.5" />
              <circle cx="12" cy="16" r="1.5" />
            </svg>
          {:else if m.icon === 'fleet'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 6h11v9H3zM14 9h4l3 3v3h-7V9z" />
              <circle cx="7" cy="17.5" r="2" />
              <circle cx="17.5" cy="17.5" r="2" />
            </svg>
          {:else if m.icon === 'structural'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <rect x="9" y="3" width="6" height="5" rx="1.5" />
              <rect x="3" y="16" width="6" height="5" rx="1.5" />
              <rect x="15" y="16" width="6" height="5" rx="1.5" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4M6 16v-2a2 2 0 012-2h8a2 2 0 012 2v2" />
            </svg>
          {:else if m.icon === 'users'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 19v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1" />
              <circle cx="9" cy="7" r="3.2" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 8v6M16 11h6" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M18 17h2" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="12" r="2" />
              <circle cx="16" cy="17" r="2" />
            </svg>
          {/if}
        </span>
        {#if !collapsed}
          <span class="menu-text">
            <span class="menu-label">{m.label}</span>
            <span class="menu-desc">{m.desc}</span>
          </span>
        {/if}
      </button>
    {/each}
  </nav>

  <div class="sidebar-footer">
    {#if $currentUser}
      <div class="user-card" class:compact={collapsed}>
        {#if $currentUser.avatar_url}
          <img class="user-avatar" src={$currentUser.avatar_url} alt={$currentUser.full_name} />
        {:else}
          <div class="user-avatar placeholder">
            {($currentUser.full_name || $currentUser.username || 'U').slice(0, 1).toUpperCase()}
          </div>
        {/if}
        {#if !collapsed}
          <div class="user-info">
            <div class="user-name">{$currentUser.full_name || $currentUser.username}</div>
            <div class="user-provider" style="text-transform:capitalize;">
              {$currentUser.role || 'pegawai'} &bull; {$currentUser.auth_provider === 'google' ? 'Gmail' : '@' + $currentUser.username}
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <button type="button" class="logout-btn" on:click={() => dispatch('logout')} title="Keluar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
      </svg>
      {#if !collapsed}
        <span>Keluar</span>
      {/if}
    </button>
  </div>
</aside>

<style>
  .sidebar-container {
    width: 282px;
    min-height: 100vh;
    position: sticky;
    top: 0;
    height: 100vh;
    background:
      radial-gradient(circle at 12% 0%, rgba(14, 165, 233, 0.16), transparent 45%),
      radial-gradient(circle at 90% 100%, rgba(16, 185, 129, 0.12), transparent 42%),
      linear-gradient(180deg, #090f1d 0%, #0f172a 55%, #080d1a 100%);
    color: #e2e8f0;
    display: flex;
    flex-direction: column;
    padding: 20px 14px;
    border-right: 1px solid rgba(148, 163, 184, 0.15);
    transition: width 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.28s ease;
    z-index: 950;
    flex-shrink: 0;
  }

  .sidebar-container.collapsed {
    width: 84px;
    padding: 20px 10px;
  }

  .sidebar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 18px;
    padding: 2px 4px 14px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.15);
  }

  .brand-text-only {
    flex: 1;
    min-width: 0;
  }

  .brand-title {
    font-weight: 800;
    font-size: 0.92rem;
    line-height: 1.3;
    letter-spacing: 0.04em;
    background: linear-gradient(90deg, #f8fafc 0%, #7dd3fc 65%, #34d399 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    word-break: break-word;
  }

  .brand-accent-bar {
    margin-top: 6px;
    height: 3px;
    width: 48px;
    border-radius: 999px;
    background: linear-gradient(90deg, #0ea5e9, #10b981);
  }

  .brand-title-compact {
    font-weight: 800;
    font-size: 0.92rem;
    letter-spacing: 0.08em;
    color: #7dd3fc;
    text-align: center;
  }

  .collapse-btn {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(148, 163, 184, 0.16);
    color: #cbd5e1;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
  }

  .collapse-btn:hover {
    background: rgba(14, 165, 233, 0.22);
    border-color: rgba(56, 189, 248, 0.45);
    color: #fff;
    transform: scale(1.08);
  }

  .collapse-btn svg {
    width: 15px;
    height: 15px;
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex: 1;
    overflow-y: auto;
    padding-right: 2px;
  }

  .menu-item {
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 10px 11px;
    border: 1px solid transparent;
    border-radius: 13px;
    background: transparent;
    color: #cbd5e1;
    text-align: left;
    cursor: pointer;
    transition:
      transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
      background 0.22s ease,
      border-color 0.22s ease,
      color 0.2s ease,
      box-shadow 0.25s ease;
    -webkit-tap-highlight-color: transparent;
  }

  .menu-glow {
    position: absolute;
    inset: 0;
    background: linear-gradient(105deg, transparent 20%, rgba(56, 189, 248, 0.16) 50%, transparent 80%);
    transform: translateX(-110%);
    transition: transform 0.55s ease;
    pointer-events: none;
  }

  .menu-indicator {
    position: absolute;
    left: 0;
    top: 18%;
    bottom: 18%;
    width: 4px;
    border-radius: 0 4px 4px 0;
    background: linear-gradient(180deg, #38bdf8, #10b981);
    transform: scaleY(0);
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .menu-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: rgba(148, 163, 184, 0.08);
    border: 1px solid rgba(148, 163, 184, 0.1);
    color: #94a3b8;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition:
      transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1),
      background 0.22s ease,
      color 0.22s ease,
      border-color 0.22s ease,
      box-shadow 0.22s ease;
  }

  .menu-icon svg {
    width: 19px;
    height: 19px;
  }

  .menu-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .menu-label {
    font-size: 0.87rem;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: #e2e8f0;
  }

  .menu-desc {
    font-size: 0.7rem;
    color: #94a3b8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .menu-item:hover,
  .menu-item.touched {
    background: rgba(14, 165, 233, 0.12);
    border-color: rgba(56, 189, 248, 0.26);
    color: #ffffff;
    transform: translateX(5px) scale(1.015);
    box-shadow: 0 8px 20px -8px rgba(14, 165, 233, 0.35);
  }

  .menu-item:hover .menu-glow,
  .menu-item.touched .menu-glow {
    transform: translateX(110%);
  }

  .menu-item:hover .menu-icon,
  .menu-item.touched .menu-icon {
    background: linear-gradient(135deg, #0284c7, #0d9488);
    border-color: transparent;
    color: #ffffff;
    transform: scale(1.13) rotate(-6deg);
    box-shadow: 0 6px 14px rgba(14, 165, 233, 0.35);
  }

  .menu-item:hover .menu-text,
  .menu-item.touched .menu-text {
    transform: translateX(3px);
  }

  .menu-item:active {
    transform: scale(0.96) translateX(2px);
  }

  .menu-item.active {
    background: linear-gradient(135deg, rgba(14, 165, 233, 0.22), rgba(16, 185, 129, 0.16));
    border-color: rgba(56, 189, 248, 0.42);
    color: #ffffff;
    box-shadow: 0 10px 24px -10px rgba(14, 165, 233, 0.48);
  }

  .menu-item.active .menu-indicator {
    transform: scaleY(1);
  }

  .menu-item.active .menu-icon {
    background: linear-gradient(135deg, #0ea5e9, #10b981);
    border-color: transparent;
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
  }

  .menu-item.active .menu-label {
    color: #ffffff;
  }

  .menu-item.active .menu-desc {
    color: #cbd5e1;
  }

  .sidebar-footer {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid rgba(148, 163, 184, 0.15);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .user-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(148, 163, 184, 0.12);
  }

  .user-card.compact {
    justify-content: center;
    padding: 8px 4px;
  }

  .user-avatar {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
  }

  .user-avatar.placeholder {
    background: linear-gradient(135deg, #0284c7, #10b981);
    color: #fff;
    font-weight: 800;
    font-size: 0.9rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .user-info {
    min-width: 0;
  }

  .user-name {
    font-size: 0.84rem;
    font-weight: 700;
    color: #f8fafc;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .user-provider {
    font-size: 0.72rem;
    color: #94a3b8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .logout-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    padding: 10px;
    border-radius: 11px;
    border: 1px solid rgba(248, 113, 113, 0.25);
    background: rgba(239, 68, 68, 0.1);
    color: #fca5a5;
    font-weight: 700;
    font-size: 0.85rem;
    cursor: pointer;
    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.2s ease, color 0.2s ease;
  }

  .logout-btn:hover {
    background: #dc2626;
    color: #fff;
    transform: translateY(-2px);
  }

  .logout-btn:active {
    transform: scale(0.96);
  }

  .logout-btn svg {
    width: 17px;
    height: 17px;
  }

  .sidebar-overlay {
    display: none;
  }

  @media (max-width: 768px) {
    .sidebar-container {
      position: fixed;
      left: 0;
      top: 0;
      transform: translateX(-100%);
    }
    .sidebar-container.mobile-open {
      transform: translateX(0);
    }
    .collapse-btn {
      display: none;
    }
    .sidebar-overlay {
      display: block;
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      z-index: 940;
    }
  }
</style>
