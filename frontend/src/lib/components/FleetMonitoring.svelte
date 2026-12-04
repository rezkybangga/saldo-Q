<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';

  let vehicles = [];
  let drivers = [];
  let logs = [];
  let contacts = [];
  let loading = true;

  let showDispatchModal = false;
  let dispatchForm = {
    asset_id: '',
    vehicle_label: '',
    driver_id: '',
    driver_name: '',
    contact_id: '',
    destination: '',
    cargo_info: '',
    reference: '',
    notes: '',
  };

  onMount(loadFleet);

  async function loadFleet() {
    loading = true;
    try {
      const [overview, cData] = await Promise.all([
        apiFetch('/api/fleet/overview'),
        apiFetch('/api/contacts'),
      ]);
      vehicles = overview?.vehicles || [];
      drivers = overview?.drivers || [];
      logs = overview?.logs || [];
      contacts = cData || [];
    } catch {
      // handled
    } finally {
      loading = false;
    }
  }

  function openDispatchModal(v) {
    const standbyDriver = drivers.find((d) => d.duty_status !== 'DELIVERING');
    dispatchForm = {
      asset_id: v.id,
      vehicle_label: `${v.name}${v.plate_number ? ' (' + v.plate_number + ')' : ''}`,
      driver_id: standbyDriver ? String(standbyDriver.id) : '',
      driver_name: standbyDriver ? standbyDriver.full_name : '',
      contact_id: '',
      destination: '',
      cargo_info: '',
      reference: '',
      notes: '',
    };
    showDispatchModal = true;
  }

  function pickDriver() {
    const d = drivers.find((x) => String(x.id) === String(dispatchForm.driver_id));
    if (d) {
      dispatchForm.driver_name = d.full_name;
    }
  }

  function pickContactDest() {
    const c = contacts.find((x) => String(x.id) === String(dispatchForm.contact_id));
    if (c) {
      dispatchForm.destination = `${c.name} — ${c.address}`;
    }
  }

  async function submitDispatch() {
    if (!dispatchForm.destination.trim()) {
      alerts.error('Tujuan pengiriman wajib diisi.', 'Validasi Pengiriman');
      return;
    }
    if (!dispatchForm.driver_id && !dispatchForm.driver_name.trim()) {
      alerts.error('Pilih driver dari Struktural atau ketik nama driver.', 'Validasi Driver');
      return;
    }

    try {
      await apiFetch('/api/fleet/dispatch', {
        method: 'POST',
        body: {
          asset_id: Number(dispatchForm.asset_id),
          driver_id: dispatchForm.driver_id ? Number(dispatchForm.driver_id) : null,
          driver_name: dispatchForm.driver_name,
          destination: dispatchForm.destination,
          cargo_info: dispatchForm.cargo_info,
          reference: dispatchForm.reference,
          notes: dispatchForm.notes,
        },
        notifySuccess: true,
        successTitle: 'Armada Diberangkatkan',
      });
      showDispatchModal = false;
      await loadFleet();
    } catch {
      // handled
    }
  }

  async function returnStandby(v) {
    if (!confirm(`Tandai armada "${v.name}" (${v.plate_number || '-'}) & driver telah selesai mengirim dan kembali READY STANDBY DI KANTOR?`)) return;
    try {
      await apiFetch('/api/fleet/return', {
        method: 'POST',
        body: { asset_id: v.id },
        notifySuccess: true,
        successTitle: 'Status Standby di Kantor',
      });
      await loadFleet();
    } catch {
      // handled
    }
  }

  $: deliveringVehicles = vehicles.filter((v) => v.dispatch_status === 'DELIVERING').length;
  $: standbyVehicles = vehicles.length - deliveringVehicles;
  $: deliveringDrivers = drivers.filter((d) => d.duty_status === 'DELIVERING').length;
  $: standbyDrivers = drivers.length - deliveringDrivers;
</script>

<div class="page-header">
  <div>
    <h1 class="page-title">Monitoring Armada Truk &amp; Driver</h1>
    <p class="page-subtitle">
      Pantau status kendaraan aset (lengkap dengan NOPOL) dan driver: sedang mengirim barang atau ready standby di kantor.
    </p>
  </div>
  <button class="btn btn-outline" on:click={loadFleet}>Refresh Status</button>
</div>

<div class="grid-4" style="margin-bottom:20px;">
  <div class="kpi-box green">
    <div class="kpi-label">Truk Ready Standby di Kantor</div>
    <div class="kpi-val">{standbyVehicles}</div>
    <div class="kpi-sub">Siap berangkat kirim barang</div>
  </div>
  <div class="kpi-box amber">
    <div class="kpi-label">Truk Sedang Mengirim</div>
    <div class="kpi-val">{deliveringVehicles}</div>
    <div class="kpi-sub">Dalam perjalanan / pengiriman</div>
  </div>
  <div class="kpi-box teal">
    <div class="kpi-label">Driver Standby di Kantor</div>
    <div class="kpi-val">{standbyDrivers}</div>
    <div class="kpi-sub">Dari data Struktural</div>
  </div>
  <div class="kpi-box blue">
    <div class="kpi-label">Driver Sedang Mengirim</div>
    <div class="kpi-val">{deliveringDrivers}</div>
    <div class="kpi-sub">Terkirim / dalam tugas jalan</div>
  </div>
</div>

<!-- MONITORING TRUK ASET -->
<div class="card" style="margin-bottom:20px;">
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
    <div>
      <h3 style="margin:0;">Status Truk &amp; Kendaraan Aset Perusahaan</h3>
      <p style="margin:3px 0 0; font-size:0.82rem; color:#64748b;">
        Data truk otomatis diambil dari menu <strong>Aset Perusahaan</strong> (Kategori: <em>Kendaraan</em>) beserta NOPOL-nya.
      </p>
    </div>
  </div>

  {#if loading}
    <div style="text-align:center; padding:32px; color:#64748b;">Memuat status armada...</div>
  {:else if vehicles.length === 0}
    <div style="text-align:center; padding:36px; color:#64748b; border:1px dashed #cbd5e1; border-radius:12px;">
      Belum ada aset berkategori <strong>Kendaraan</strong>. Tambahkan truk beserta NOPOL-nya di menu <strong>Aset Perusahaan</strong>.
    </div>
  {:else}
    <div class="fleet-grid">
      {#each vehicles as v}
        <div class="fleet-card" class:delivering={v.dispatch_status === 'DELIVERING'}>
          <div class="fc-head">
            <div style="display:flex; align-items:center; gap:10px;">
              {#if v.item_photo}
                <img src={v.item_photo} alt={v.name} class="veh-thumb" />
              {:else}
                <div class="veh-thumb placeholder">TRK</div>
              {/if}
              <div>
                <div style="font-weight:800; font-size:0.98rem;">{v.name}</div>
                <div style="display:flex; gap:6px; align-items:center; margin-top:3px;">
                  <span class="plate-pill">{v.plate_number || 'NOPOL BELUM DIISI'}</span>
                  <span style="font-size:0.74rem; color:#64748b;">{v.asset_code}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="status-banner {v.dispatch_status === 'DELIVERING' ? 'busy' : 'ready'}">
            <span class="pulse-dot"></span>
            <span>
              {v.dispatch_status === 'DELIVERING' ? 'SEDANG MENGIRIM BARANG' : 'READY STANDBY DI KANTOR'}
            </span>
          </div>

          {#if v.dispatch_status === 'DELIVERING'}
            <div class="dispatch-info">
              <div><span>Driver:</span> <strong>{v.current_driver_name || '-'}</strong></div>
              <div><span>Tujuan:</span> <strong>{v.current_destination || '-'}</strong></div>
              {#if v.current_cargo}
                <div><span>Muatan:</span> <strong>{v.current_cargo}</strong></div>
              {/if}
              {#if v.last_dispatch_at}
                <div><span>Berangkat:</span> {v.last_dispatch_at}</div>
              {/if}
            </div>
            <button class="btn btn-success" style="width:100%;" on:click={() => returnStandby(v)}>
              Selesai Kirim &rarr; Standby di Kantor
            </button>
          {:else}
            <div class="standby-note">
              Kondisi: <strong>{v.condition_status}</strong> &bull; Armada siap digunakan mengirim barang.
            </div>
            <button class="btn btn-primary" style="width:100%;" on:click={() => openDispatchModal(v)}>
              Berangkatkan / Kirim Barang
            </button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<!-- MONITORING DRIVER + RIWAYAT -->
<div class="grid-2">
  <div class="card">
    <h3 style="margin-top:0;">Monitoring Status Driver (Struktural)</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nama Driver / Pegawai</th>
            <th>Status</th>
            <th>Armada / Tujuan</th>
          </tr>
        </thead>
        <tbody>
          {#if drivers.length === 0}
            <tr><td colspan="3" style="text-align:center; padding:24px; color:#64748b;">Belum ada data pegawai di menu Struktural.</td></tr>
          {:else}
            {#each drivers as d}
              <tr>
                <td>
                  <div style="font-weight:700;">{d.full_name}</div>
                  <div style="font-size:0.75rem; color:#64748b;">{d.position_title} {d.phone ? `• ${d.phone}` : ''}</div>
                </td>
                <td>
                  {#if d.duty_status === 'DELIVERING'}
                    <span class="badge badge-warning">Terkirim / Mengirim</span>
                  {:else}
                    <span class="badge badge-success">Standby di Kantor</span>
                  {/if}
                </td>
                <td style="font-size:0.82rem;">
                  {#if d.duty_status === 'DELIVERING'}
                    <div style="font-weight:700;">{d.current_vehicle_plate}</div>
                    <div style="color:#64748b;">Ke: {d.current_destination}</div>
                  {:else}
                    <span style="color:#64748b;">Standby di Kantor</span>
                  {/if}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h3 style="margin-top:0;">Riwayat Pengiriman Armada</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Armada &amp; NOPOL</th>
            <th>Driver &amp; Muatan</th>
            <th>Status &amp; Waktu</th>
          </tr>
        </thead>
        <tbody>
          {#if logs.length === 0}
            <tr><td colspan="3" style="text-align:center; padding:24px; color:#64748b;">Belum ada riwayat pengiriman.</td></tr>
          {:else}
            {#each logs as lg}
              <tr>
                <td>
                  <div style="font-weight:700;">{lg.vehicle_name}</div>
                  {#if lg.plate_number}<span class="plate-pill">{lg.plate_number}</span>{/if}
                </td>
                <td>
                  <div style="font-weight:700;">{lg.driver_name}</div>
                  <div style="font-size:0.76rem; color:#475569;">Ke: {lg.destination}</div>
                  {#if lg.cargo_info}<div style="font-size:0.75rem; color:#0369a1;">Muatan: {lg.cargo_info}</div>{/if}
                </td>
                <td>
                  <span class="badge {lg.status === 'DELIVERING' ? 'badge-warning' : 'badge-success'}">
                    {lg.status === 'DELIVERING' ? 'Mengirim' : 'Selesai'}
                  </span>
                  <div style="font-size:0.72rem; color:#64748b; margin-top:3px;">
                    Keluar: {lg.departed_at}
                    {#if lg.returned_at}<br />Kembali: {lg.returned_at}{/if}
                  </div>
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </div>
</div>

{#if showDispatchModal}
  <div class="modal-backdrop">
    <div class="modal-box" style="max-width:580px;">
      <div class="modal-header">
        <h3 class="modal-title">Berangkatkan Armada: {dispatchForm.vehicle_label}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showDispatchModal = false)}>Tutup</button>
      </div>
      <form on:submit|preventDefault={submitDispatch}>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Pilih Driver (dari Struktural)</label>
            <select class="select" bind:value={dispatchForm.driver_id} on:change={pickDriver}>
              <option value="">-- Ketik Manual --</option>
              {#each drivers as d}
                <option value={String(d.id)} disabled={d.duty_status === 'DELIVERING'}>
                  {d.full_name} ({d.duty_status === 'DELIVERING' ? 'Sedang Mengirim' : 'Standby'})
                </option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Nama Driver</label>
            <input class="input" type="text" placeholder="Nama driver" bind:value={dispatchForm.driver_name} />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Pilih Tujuan dari Pelanggan / Instansi (Opsional)</label>
          <select class="select" bind:value={dispatchForm.contact_id} on:change={pickContactDest}>
            <option value="">-- Isi Tujuan Manual --</option>
            {#each contacts as c}
              <option value={String(c.id)}>[{c.category_name}] {c.name}</option>
            {/each}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Alamat / Proyek Tujuan Pengiriman</label>
          <input class="input" type="text" placeholder="Contoh: Proyek Jalan Tol / PT Maju Jaya" bind:value={dispatchForm.destination} />
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Muatan Barang &amp; Tonase</label>
            <input class="input" type="text" placeholder="Contoh: Koral 1/2 - 12 Ton" bind:value={dispatchForm.cargo_info} />
          </div>
          <div class="form-group">
            <label class="form-label">Ref. No. Invoice / Surat Jalan</label>
            <input class="input" type="text" placeholder="Contoh: INV-202612-0001" bind:value={dispatchForm.reference} />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Catatan Pengiriman</label>
          <input class="input" type="text" placeholder="Catatan untuk driver..." bind:value={dispatchForm.notes} />
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showDispatchModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Kirim Barang Sekarang</button>
        </div>
      </form>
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
  .kpi-box.green { border-top-color: #16a34a; }
  .kpi-box.amber { border-top-color: #d97706; }
  .kpi-box.teal { border-top-color: #0d9488; }
  .kpi-box.blue { border-top-color: #0284c7; }

  .kpi-label { font-size: 0.76rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; }
  .kpi-val { font-size: 1.5rem; font-weight: 800; margin: 6px 0 3px; }
  .kpi-sub { font-size: 0.76rem; color: var(--text-muted); }

  .fleet-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 16px;
  }

  .fleet-card {
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-shadow: var(--shadow);
  }

  .fleet-card.delivering {
    border-color: #fdba74;
    background: linear-gradient(180deg, #fffbeb 0%, #ffffff 45%);
  }

  .veh-thumb {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    object-fit: cover;
    border: 1px solid #e2e8f0;
    flex-shrink: 0;
  }

  .veh-thumb.placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #0f172a;
    color: #fff;
    font-weight: 800;
    font-size: 0.8rem;
  }

  .plate-pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 6px;
    background: #0f172a;
    color: #f8fafc;
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.05em;
  }

  .status-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 12px;
    border-radius: 10px;
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.03em;
  }

  .status-banner.ready {
    background: #dcfce7;
    color: #166534;
  }

  .status-banner.busy {
    background: #fef3c7;
    color: #92400e;
  }

  .pulse-dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: currentColor;
  }

  .dispatch-info {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 0.82rem;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .dispatch-info span {
    color: #64748b;
  }

  .standby-note {
    font-size: 0.82rem;
    color: #475569;
    padding: 8px 0;
  }
</style>
