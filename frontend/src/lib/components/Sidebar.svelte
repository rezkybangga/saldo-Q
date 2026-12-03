<script>
  import { createEventDispatcher } from 'svelte';
  import { currentUser } from '../stores/auth.js';

  export let activePage = 'dashboard';
  export let collapsed = false;
  export let mobileOpen = false;

  const dispatch = createEventDispatcher();

  let touchedId = null;

  const allMenus = [
    { id: 'dashboard', label: 'Dashboard', desc: 'Ringkasan Bisnis', icon: 'home' },
    { id: 'accounting', label: 'Akuntansi', desc: 'Jurnal, Kas & Laba Rugi', icon: 'ledger' },
    { id: 'contacts', label: 'Relasi & Maps', desc: 'Pelanggan, Vendor, Instansi', icon: 'contacts' },
    { id: 'documents', label: 'Nota, Invoice & Kwitansi', desc: 'Dokumen & Tagihan', icon: 'doc' },
    { id: 'gallery', label: 'Gallery Pengerjaan', desc: 'Bukti Foto & Deskripsi', icon: 'gallery' },
    { id: 'esurat', label: 'e-Surat', desc: 'Jalan, Penawaran, Kerjasama', icon: 'mail' },
    { id: 'structural', label: 'Struktural', desc: 'Direktur & Data Pegawai', icon: 'org' },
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
    <div class="brand">
      <div class="brand-logo">SQ</div>
      {#if !collapsed}
        <div class="brand-text">
          <div class="brand-name">Saldo-Q</div>
          <div class="brand-tag">Business &amp; Accounting</div>
        </div>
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
          {#if m.icon === 'home'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          {:else if m.icon === 'ledger'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          {:else if m.icon === 'contacts'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          {:else if m.icon === 'doc'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          {:else if m.icon === 'gallery'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          {:else if m.icon === 'mail'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          {:else if m.icon === 'org'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          {:else if m.icon === 'users'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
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
    width: 274px;
    min-height: 100vh;
    position: sticky;
    top: 0;
    height: 100vh;
    background: linear-gradient(180deg, #0f172a 0%, #111c33 60%, #0b1222 100%);
    color: #e2e8f0;
    display: flex;
    flex-direction: column;
    padding: 18px 12px;
    border-right: 1px solid rgba(148, 163, 184, 0.14);
    transition: width 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.28s ease;
    z-index: 950;
    flex-shrink: 0;
  }

  .sidebar-container.collapsed {
    width: 82px;
    padding: 18px 10px;
  }

  .sidebar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 22px;
    padding: 4px 4px 12px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 11px;
    overflow: hidden;
  }

  .brand-logo {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: linear-gradient(135deg, #3b82f6, #6366f1);
    color: #fff;
    font-weight: 800;
    font-size: 1rem;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: 0 8px 20px rgba(59, 130, 246, 0.35);
  }

  .brand-name {
    font-weight: 800;
    font-size: 1.1rem;
    color: #fff;
    letter-spacing: -0.02em;
  }

  .brand-tag {
    font-size: 0.7rem;
    color: #94a3b8;
  }

  .collapse-btn {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #cbd5e1;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.2s ease, transform 0.2s ease;
  }

  .collapse-btn:hover {
    background: rgba(59, 130, 246, 0.25);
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
    gap: 7px;
    flex: 1;
    overflow-y: auto;
    padding-right: 2px;
  }

  /* Tactile animation when touched/hovered on EVERY menu item */
  .menu-item {
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 11px 12px;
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
    background: linear-gradient(105deg, transparent 20%, rgba(96, 165, 250, 0.18) 50%, transparent 80%);
    transform: translateX(-110%);
    transition: transform 0.55s ease;
    pointer-events: none;
  }

  .menu-indicator {
    position: absolute;
    left: 0;
    top: 20%;
    bottom: 20%;
    width: 4px;
    border-radius: 0 4px 4px 0;
    background: linear-gradient(180deg, #60a5fa, #818cf8);
    transform: scaleY(0);
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .menu-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.22s ease, color 0.22s ease;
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
    font-size: 0.88rem;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .menu-desc {
    font-size: 0.7rem;
    color: #94a3b8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Hover & Touch Interactive Animations */
  .menu-item:hover,
  .menu-item.touched {
    background: rgba(59, 130, 246, 0.14);
    border-color: rgba(96, 165, 250, 0.28);
    color: #ffffff;
    transform: translateX(5px) scale(1.015);
    box-shadow: 0 8px 20px -6px rgba(37, 99, 235, 0.35);
  }

  .menu-item:hover .menu-glow,
  .menu-item.touched .menu-glow {
    transform: translateX(110%);
  }

  .menu-item:hover .menu-icon,
  .menu-item.touched .menu-icon {
    background: linear-gradient(135deg, #3b82f6, #6366f1);
    color: #fff;
    transform: scale(1.14) rotate(-6deg);
  }

  .menu-item:hover .menu-text,
  .menu-item.touched .menu-text {
    transform: translateX(3px);
  }

  .menu-item:active {
    transform: scale(0.96) translateX(2px);
  }

  .menu-item.active {
    background: linear-gradient(135deg, rgba(37, 99, 235, 0.34), rgba(99, 102, 241, 0.24));
    border-color: rgba(96, 165, 250, 0.45);
    color: #ffffff;
    box-shadow: 0 10px 24px -8px rgba(37, 99, 235, 0.45);
  }

  .menu-item.active .menu-indicator {
    transform: scaleY(1);
  }

  .menu-item.active .menu-icon {
    background: linear-gradient(135deg, #2563eb, #4f46e5);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.45);
  }

  .menu-item.active .menu-desc {
    color: #cbd5e1;
  }

  .sidebar-footer {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid rgba(148, 163, 184, 0.14);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .user-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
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
    background: linear-gradient(135deg, #0ea5e9, #2563eb);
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
    color: #fff;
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
    background: rgba(239, 68, 68, 0.12);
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
