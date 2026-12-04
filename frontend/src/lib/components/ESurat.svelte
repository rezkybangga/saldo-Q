<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '../api.js';
  import { alerts } from '../stores/alert.js';
  import { companySettings } from '../stores/auth.js';
  import { formatRupiah, formatDateID, todayISO } from '../utils/format.js';

  let letters = [];
  let contacts = [];
  let structuralMembers = [];
  let vehicleAssets = [];
  let selectedSenderId = '';
  let selectedParty1Id = '';
  let selectedDriverId = '';
  let selectedVehicleId = '';
  let filterType = '';
  let search = '';

  let showModal = false;
  let editingId = null;
  let previewLetter = null;

  let form = createEmptyLetter('SURAT_JALAN');

  function getDefaultDirector() {
    return (
      structuralMembers.find((m) => m.position_type === 'DIREKTUR') ||
      structuralMembers[0] ||
      null
    );
  }

  function defaultPayload(type) {
    const dir = getDefaultDirector();
    if (type === 'SURAT_JALAN') {
      return {
        driver_name: '',
        vehicle_number: '',
        delivery_note: 'Harap diperiksa dan diterima barang tersebut di atas dalam kondisi baik.',
        items: [{ name: '', qty: 1, unit: 'unit', note: '' }],
      };
    }
    if (type === 'SURAT_PENAWARAN') {
      return {
        validity: '14 hari kerja sejak tanggal surat',
        opening:
          'Dengan hormat,\nBersama surat ini kami mengajukan penawaran harga barang/jasa dengan rincian sebagai berikut:',
        closing:
          'Demikian surat penawaran ini kami sampaikan. Besar harapan kami untuk dapat bekerja sama dengan Bapak/Ibu. Atas perhatiannya kami ucapkan terima kasih.',
        terms: '1. Pembayaran DP 50% dan pelunasan setelah pekerjaan selesai.\n2. Harga belum termasuk pajak apabila tidak disebutkan.',
        items: [{ name: '', qty: 1, unit: 'paket', price: 0 }],
      };
    }
    return {
      party1_name: dir ? dir.full_name : $companySettings.leader_name || 'Administrator',
      party1_title: dir ? dir.position_title : $companySettings.leader_title || 'Direktur',
      party1_company: $companySettings.company_name || 'PT Saldo-Q Nusantara',
      party2_name: '',
      party2_title: 'Pimpinan / Penanggung Jawab',
      party2_company: '',
      start_date: todayISO(),
      end_date: '',
      scope: 'Pelaksanaan pengadaan barang, jasa, dan dukungan operasional sesuai kesepakatan bersama.',
      clauses: [
        'Kedua belah pihak sepakat melaksanakan kerja sama secara profesional dan saling menguntungkan.',
        'Rincian biaya, jadwal pengerjaan, dan spesifikasi teknis diatur dalam lampiran atau dokumen penawaran yang disetujui.',
        'Perjanjian ini berlaku sejak ditandatangani hingga jangka waktu berakhir atau diperpanjang atas persetujuan bersama.',
      ],
    };
  }

  function createEmptyLetter(type = 'SURAT_JALAN') {
    const dir = getDefaultDirector();
    const defaultSubject =
      type === 'SURAT_JALAN'
        ? 'Pengiriman Barang / Material'
        : type === 'SURAT_PENAWARAN'
        ? 'Penawaran Harga Pekerjaan & Pengadaan'
        : 'Perjanjian Kerja Sama Operasional';

    return {
      letter_type: type,
      letter_number: '',
      letter_date: todayISO(),
      subject: defaultSubject,
      contact_id: '',
      recipient_name: '',
      recipient_title: 'Pimpinan / Bagian Pengadaan',
      recipient_address: '',
      recipient_phone: '',
      sender_name: dir ? dir.full_name : $companySettings.leader_name || 'Administrator',
      sender_title: dir ? dir.position_title : $companySettings.leader_title || 'Direktur',
      attachment: type === 'SURAT_PENAWARAN' ? '1 Berkas' : '-',
      status: 'TERKIRIM',
      payload: defaultPayload(type),
    };
  }

  onMount(loadAll);

  async function loadAll() {
    try {
      const [lData, cData, sData, vData] = await Promise.all([
        apiFetch(`/api/letters?letter_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`),
        apiFetch('/api/contacts'),
        apiFetch('/api/structural?active_only=1'),
        apiFetch('/api/assets?category=Kendaraan'),
      ]);
      letters = lData || [];
      contacts = cData || [];
      structuralMembers = sData || [];
      vehicleAssets = vData || [];
    } catch {
      // handled
    }
  }

  async function loadLetters() {
    try {
      letters = (await apiFetch(`/api/letters?letter_type=${encodeURIComponent(filterType)}&q=${encodeURIComponent(search)}`)) || [];
    } catch {
      // handled
    }
  }

  function parsePayload(letter) {
    try {
      return JSON.parse(letter.payload_json || '{}');
    } catch {
      return {};
    }
  }

  function openNew(type) {
    editingId = null;
    form = createEmptyLetter(type);
    const dir = getDefaultDirector();
    selectedSenderId = dir ? String(dir.id) : '';
    selectedParty1Id = dir ? String(dir.id) : '';
    selectedDriverId = '';
    selectedVehicleId = '';
    showModal = true;
  }

  function openEdit(letter) {
    editingId = letter.id;
    const payload = { ...defaultPayload(letter.letter_type), ...parsePayload(letter) };
    const matchedSender = structuralMembers.find((m) => m.full_name === letter.sender_name);
    const matchedParty1 = structuralMembers.find((m) => m.full_name === payload.party1_name);
    const matchedDriver = structuralMembers.find((m) => m.full_name === payload.driver_name);
    selectedSenderId = matchedSender ? String(matchedSender.id) : '';
    selectedParty1Id = matchedParty1 ? String(matchedParty1.id) : '';
    selectedDriverId = matchedDriver ? String(matchedDriver.id) : '';

    form = {
      letter_type: letter.letter_type,
      letter_number: letter.letter_number,
      letter_date: letter.letter_date,
      subject: letter.subject,
      contact_id: letter.contact_id || '',
      recipient_name: letter.recipient_name,
      recipient_title: letter.recipient_title || '',
      recipient_address: letter.recipient_address || '',
      recipient_phone: letter.recipient_phone || '',
      sender_name: letter.sender_name || '',
      sender_title: letter.sender_title || '',
      attachment: letter.attachment || '-',
      status: letter.status,
      payload,
    };
    showModal = true;
  }

  function pickSender() {
    const m = structuralMembers.find((x) => String(x.id) === String(selectedSenderId));
    if (m) {
      form.sender_name = m.full_name;
      form.sender_title = m.position_title;
    }
  }

  function pickParty1() {
    const m = structuralMembers.find((x) => String(x.id) === String(selectedParty1Id));
    if (m) {
      form.payload.party1_name = m.full_name;
      form.payload.party1_title = m.position_title;
      form.sender_name = m.full_name;
      form.sender_title = m.position_title;
      selectedSenderId = String(m.id);
    }
  }

  function pickDriver() {
    const m = structuralMembers.find((x) => String(x.id) === String(selectedDriverId));
    if (m) {
      form.payload.driver_name = m.full_name;
    }
  }

  function pickVehicleAsset() {
    const v = vehicleAssets.find((x) => String(x.id) === String(selectedVehicleId));
    if (v) {
      form.payload.vehicle_number = v.plate_number ? `${v.plate_number} (${v.name})` : v.name;
    }
  }

  function pickContact() {
    const c = contacts.find((x) => String(x.id) === String(form.contact_id));
    if (!c) return;
    form.recipient_name = c.name;
    form.recipient_address = c.address;
    form.recipient_phone = c.phone;
    if (c.pic_name) form.recipient_title = c.pic_name;
    if (form.letter_type === 'SURAT_KERJASAMA') {
      form.payload.party2_company = c.name;
      form.payload.party2_name = c.pic_name || c.name;
    }
  }

  function changeType(newType) {
    const oldRecipient = {
      contact_id: form.contact_id,
      recipient_name: form.recipient_name,
      recipient_title: form.recipient_title,
      recipient_address: form.recipient_address,
      recipient_phone: form.recipient_phone,
    };
    form = { ...createEmptyLetter(newType), ...oldRecipient };
  }

  function addPayloadItem() {
    if (form.letter_type === 'SURAT_JALAN') {
      form.payload.items = [...form.payload.items, { name: '', qty: 1, unit: 'unit', note: '' }];
    } else if (form.letter_type === 'SURAT_PENAWARAN') {
      form.payload.items = [...form.payload.items, { name: '', qty: 1, unit: 'paket', price: 0 }];
    }
  }

  function removePayloadItem(idx) {
    if (form.payload.items.length <= 1) return;
    form.payload.items = form.payload.items.filter((_, i) => i !== idx);
  }

  function addClause() {
    form.payload.clauses = [...form.payload.clauses, ''];
  }

  function removeClause(idx) {
    if (form.payload.clauses.length <= 1) return;
    form.payload.clauses = form.payload.clauses.filter((_, i) => i !== idx);
  }

  async function saveLetter() {
    if (!form.subject.trim() || !form.recipient_name.trim()) {
      alerts.error('Perihal surat dan nama tujuan / penerima wajib diisi.', 'Validasi e-Surat');
      return;
    }

    const body = {
      letter_type: form.letter_type,
      letter_number: form.letter_number,
      letter_date: form.letter_date,
      subject: form.subject,
      contact_id: form.contact_id ? Number(form.contact_id) : null,
      recipient_name: form.recipient_name,
      recipient_title: form.recipient_title,
      recipient_address: form.recipient_address,
      recipient_phone: form.recipient_phone,
      sender_name: form.sender_name,
      sender_title: form.sender_title,
      attachment: form.attachment,
      status: form.status,
      payload_json: JSON.stringify(form.payload),
    };

    try {
      if (editingId) {
        await apiFetch(`/api/letters/${editingId}`, {
          method: 'PUT',
          body,
          notifySuccess: true,
          successTitle: 'e-Surat Diperbarui',
        });
      } else {
        await apiFetch('/api/letters', {
          method: 'POST',
          body,
          notifySuccess: true,
          successTitle: 'e-Surat Dibuat',
        });
      }
      showModal = false;
      await loadLetters();
    } catch {
      // handled
    }
  }

  async function deleteLetter(letter) {
    if (!confirm(`Hapus ${letter.letter_number}?`)) return;
    try {
      await apiFetch(`/api/letters/${letter.id}`, {
        method: 'DELETE',
        notifySuccess: true,
        successTitle: 'e-Surat Dihapus',
      });
      await loadLetters();
    } catch {
      // handled
    }
  }

  function typeLabel(t) {
    if (t === 'SURAT_JALAN') return 'Surat Jalan';
    if (t === 'SURAT_PENAWARAN') return 'Surat Penawaran';
    return 'Surat Kerjasama';
  }

  $: penawaranTotal =
    form.letter_type === 'SURAT_PENAWARAN'
      ? (form.payload.items || []).reduce((s, it) => s + Number(it.qty || 0) * Number(it.price || 0), 0)
      : 0;
</script>

<div class="page-header no-print">
  <div>
    <h1 class="page-title">e-Surat Digital</h1>
    <p class="page-subtitle">Buat dan cetak Surat Jalan, Surat Penawaran, serta Surat Perjanjian Kerjasama resmi.</p>
  </div>
  <div style="display:flex; gap:8px; flex-wrap:wrap;">
    <button class="btn btn-outline" on:click={() => openNew('SURAT_JALAN')}>+ Surat Jalan</button>
    <button class="btn btn-primary" on:click={() => openNew('SURAT_PENAWARAN')}>+ Surat Penawaran</button>
    <button class="btn btn-success" on:click={() => openNew('SURAT_KERJASAMA')}>+ Surat Kerjasama</button>
  </div>
</div>

<div class="tabs no-print">
  <button class="tab-btn" class:active={filterType === ''} on:click={() => { filterType = ''; loadLetters(); }}>
    Semua e-Surat
  </button>
  <button class="tab-btn" class:active={filterType === 'SURAT_JALAN'} on:click={() => { filterType = 'SURAT_JALAN'; loadLetters(); }}>
    Surat Jalan
  </button>
  <button class="tab-btn" class:active={filterType === 'SURAT_PENAWARAN'} on:click={() => { filterType = 'SURAT_PENAWARAN'; loadLetters(); }}>
    Surat Penawaran
  </button>
  <button class="tab-btn" class:active={filterType === 'SURAT_KERJASAMA'} on:click={() => { filterType = 'SURAT_KERJASAMA'; loadLetters(); }}>
    Surat Kerjasama
  </button>
</div>

<div class="card no-print">
  <div style="margin-bottom:14px;">
    <input
      class="input"
      style="max-width:320px;"
      type="text"
      placeholder="Cari nomor surat, perihal, tujuan..."
      bind:value={search}
      on:input={loadLetters}
    />
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nomor &amp; Tanggal</th>
          <th>Jenis Surat</th>
          <th>Perihal</th>
          <th>Tujuan / Pihak II</th>
          <th>Status</th>
          <th style="text-align:center;">Aksi</th>
        </tr>
      </thead>
      <tbody>
        {#if letters.length === 0}
          <tr><td colspan="6" style="text-align:center; padding:34px; color:#64748b;">Belum ada dokumen e-Surat.</td></tr>
        {:else}
          {#each letters as l}
            <tr>
              <td>
                <div style="font-weight:800;">{l.letter_number}</div>
                <div style="font-size:0.75rem; color:#64748b;">{formatDateID(l.letter_date)}</div>
              </td>
              <td>
                <span class="badge {l.letter_type === 'SURAT_JALAN' ? 'badge-warning' : l.letter_type === 'SURAT_PENAWARAN' ? 'badge-info' : 'badge-success'}">
                  {typeLabel(l.letter_type)}
                </span>
              </td>
              <td style="font-weight:700;">{l.subject}</td>
              <td>
                <div>{l.recipient_name}</div>
                <div style="font-size:0.75rem; color:#64748b;">{l.recipient_phone || ''}</div>
              </td>
              <td><span class="badge badge-neutral">{l.status}</span></td>
              <td style="text-align:center;">
                <div style="display:inline-flex; gap:6px; flex-wrap:wrap; justify-content:center;">
                  <button class="btn btn-outline btn-sm" on:click={() => (previewLetter = { ...l, payload: parsePayload(l) })}>
                    Preview / Cetak
                  </button>
                  <button class="btn btn-outline btn-sm" on:click={() => openEdit(l)}>Edit</button>
                  <button class="btn btn-danger btn-sm" on:click={() => deleteLetter(l)}>Hapus</button>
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
  <div class="modal-backdrop no-print">
    <div class="modal-box wide">
      <div class="modal-header">
        <h3 class="modal-title">{editingId ? `Edit ${typeLabel(form.letter_type)}` : `Buat ${typeLabel(form.letter_type)}`}</h3>
        <button class="btn btn-outline btn-sm" on:click={() => (showModal = false)}>Tutup</button>
      </div>

      <form on:submit|preventDefault={saveLetter}>
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Jenis e-Surat</label>
            <select
              class="select"
              bind:value={form.letter_type}
              disabled={Boolean(editingId)}
              on:change={(e) => changeType(e.target.value)}
            >
              <option value="SURAT_JALAN">Surat Jalan</option>
              <option value="SURAT_PENAWARAN">Surat Penawaran</option>
              <option value="SURAT_KERJASAMA">Surat Kerjasama</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tanggal Surat</label>
            <input class="input" type="date" bind:value={form.letter_date} />
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="select" bind:value={form.status}>
              <option value="DRAFT">DRAFT</option>
              <option value="TERKIRIM">TERKIRIM</option>
              <option value="DISETUJUI">DISETUJUI</option>
              <option value="SELESAI">SELESAI</option>
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Perihal / Judul Surat</label>
            <input class="input" type="text" bind:value={form.subject} />
          </div>
          <div class="form-group">
            <label class="form-label">Lampiran</label>
            <input class="input" type="text" placeholder="- / 1 Berkas" bind:value={form.attachment} />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Pilih Tujuan dari Relasi (Auto-isi)</label>
            <select class="select" bind:value={form.contact_id} on:change={pickContact}>
              <option value="">-- Input Manual --</option>
              {#each contacts as c}
                <option value={c.id}>[{c.category_name}] {c.name}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Nama Tujuan / Instansi / Pelanggan</label>
            <input class="input" type="text" bind:value={form.recipient_name} />
          </div>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label">Jabatan / UP Tujuan</label>
            <input class="input" type="text" bind:value={form.recipient_title} />
          </div>
          <div class="form-group">
            <label class="form-label">Alamat Tujuan</label>
            <input class="input" type="text" bind:value={form.recipient_address} />
          </div>
          <div class="form-group">
            <label class="form-label">Telepon Tujuan</label>
            <input class="input" type="text" bind:value={form.recipient_phone} />
          </div>
        </div>

        {#if form.letter_type === 'SURAT_JALAN'}
          <div class="sub-section">
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Pengirim / Driver (Link Struktural atau Ketik)</label>
                <select class="select" bind:value={selectedDriverId} on:change={pickDriver} style="margin-bottom:6px;">
                  <option value="">-- Pilih Pegawai dari Struktural (Opsional) --</option>
                  {#each structuralMembers as sm}
                    <option value={String(sm.id)}>[{sm.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai'}] {sm.full_name} — {sm.position_title}</option>
                  {/each}
                </select>
                <input class="input" type="text" placeholder="Nama pengirim / driver" bind:value={form.payload.driver_name} />
              </div>
              <div class="form-group">
                <label class="form-label">Nomor Kendaraan / Truk Aset (NOPOL)</label>
                <select class="select" bind:value={selectedVehicleId} on:change={pickVehicleAsset} style="margin-bottom:6px;">
                  <option value="">-- Pilih Truk dari Aset Perusahaan (Opsional) --</option>
                  {#each vehicleAssets as va}
                    <option value={String(va.id)}>
                      {va.plate_number || 'Tanpa NOPOL'} — {va.name} ({va.dispatch_status === 'DELIVERING' ? 'Mengirim' : 'Standby'})
                    </option>
                  {/each}
                </select>
                <input class="input" type="text" placeholder="Contoh: B 1234 XYZ" bind:value={form.payload.vehicle_number} />
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>Daftar Barang yang Dikirim</strong>
              <button type="button" class="btn btn-outline btn-sm" on:click={addPayloadItem}>+ Tambah Barang</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Nama Barang</th>
                  <th style="width:90px;">Qty</th>
                  <th style="width:100px;">Satuan</th>
                  <th>Keterangan</th>
                  <th style="width:55px;"></th>
                </tr>
              </thead>
              <tbody>
                {#each form.payload.items as it, idx}
                  <tr>
                    <td><input class="input" type="text" placeholder="Nama barang" bind:value={it.name} /></td>
                    <td><input class="input" type="number" min="1" step="any" bind:value={it.qty} /></td>
                    <td><input class="input" type="text" bind:value={it.unit} /></td>
                    <td><input class="input" type="text" placeholder="Kondisi baik / segel" bind:value={it.note} /></td>
                    <td><button type="button" class="btn btn-danger btn-sm" on:click={() => removePayloadItem(idx)}>&times;</button></td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <div class="form-group" style="margin-top:10px;">
              <label class="form-label">Catatan Pengiriman</label>
              <input class="input" type="text" bind:value={form.payload.delivery_note} />
            </div>
          </div>
        {:else if form.letter_type === 'SURAT_PENAWARAN'}
          <div class="sub-section">
            <div class="form-group">
              <label class="form-label">Masa Berlaku Penawaran</label>
              <input class="input" type="text" bind:value={form.payload.validity} />
            </div>
            <div class="form-group">
              <label class="form-label">Paragraf Pembuka</label>
              <textarea class="textarea" rows="3" bind:value={form.payload.opening}></textarea>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>Rincian Item Penawaran Harga</strong>
              <button type="button" class="btn btn-outline btn-sm" on:click={addPayloadItem}>+ Tambah Item</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Uraian Barang / Jasa</th>
                  <th style="width:90px;">Qty</th>
                  <th style="width:100px;">Satuan</th>
                  <th style="width:150px;">Harga Satuan</th>
                  <th style="width:140px; text-align:right;">Subtotal</th>
                  <th style="width:55px;"></th>
                </tr>
              </thead>
              <tbody>
                {#each form.payload.items as it, idx}
                  <tr>
                    <td><input class="input" type="text" placeholder="Uraian pekerjaan/item" bind:value={it.name} /></td>
                    <td><input class="input" type="number" min="1" step="any" bind:value={it.qty} /></td>
                    <td><input class="input" type="text" bind:value={it.unit} /></td>
                    <td><input class="input" type="number" min="0" step="any" bind:value={it.price} /></td>
                    <td style="text-align:right; font-weight:700;">{formatRupiah(Number(it.qty || 0) * Number(it.price || 0))}</td>
                    <td><button type="button" class="btn btn-danger btn-sm" on:click={() => removePayloadItem(idx)}>&times;</button></td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <div style="text-align:right; font-weight:800; margin:10px 0;">
              Total Penawaran: {formatRupiah(penawaranTotal)}
            </div>

            <div class="form-group">
              <label class="form-label">Syarat &amp; Ketentuan</label>
              <textarea class="textarea" rows="3" bind:value={form.payload.terms}></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Paragraf Penutup</label>
              <textarea class="textarea" rows="2" bind:value={form.payload.closing}></textarea>
            </div>
          </div>
        {:else}
          <div class="sub-section">
            <div class="grid-2">
              <div>
                <h4 style="margin:0 0 8px;">Pihak Pertama (Link dari Struktural)</h4>
                <div class="form-group">
                  <label class="form-label">Pilih Penandatangan Pihak I (Direktur / Pegawai)</label>
                  <select class="select" bind:value={selectedParty1Id} on:change={pickParty1}>
                    {#if structuralMembers.length === 0}
                      <option value="">{form.payload.party1_name} ({form.payload.party1_title})</option>
                    {:else}
                      {#if !selectedParty1Id && form.payload.party1_name}
                        <option value="">{form.payload.party1_name} ({form.payload.party1_title})</option>
                      {/if}
                      {#each structuralMembers as sm}
                        <option value={String(sm.id)}>
                          [{sm.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai'}] {sm.full_name} — {sm.position_title}
                        </option>
                      {/each}
                    {/if}
                  </select>
                  {#if form.payload.party1_name}
                    <div style="font-size:0.75rem; color:#2563eb; font-weight:600; margin-top:4px;">
                      TTD Pihak I: {form.payload.party1_name} ({form.payload.party1_title})
                    </div>
                  {/if}
                </div>
                <div class="form-group">
                  <label class="form-label">Instansi / Perusahaan Pihak I</label>
                  <input class="input" type="text" bind:value={form.payload.party1_company} />
                </div>
              </div>
              <div>
                <h4 style="margin:0 0 8px;">Pihak Kedua (Mitra / Relasi)</h4>
                <div class="form-group">
                  <label class="form-label">Nama Penandatangan II</label>
                  <input class="input" type="text" bind:value={form.payload.party2_name} />
                </div>
                <div class="form-group">
                  <label class="form-label">Jabatan Pihak II</label>
                  <input class="input" type="text" bind:value={form.payload.party2_title} />
                </div>
                <div class="form-group">
                  <label class="form-label">Instansi / Perusahaan Pihak II</label>
                  <input class="input" type="text" bind:value={form.payload.party2_company} />
                </div>
              </div>
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Tanggal Mulai Kerjasama</label>
                <input class="input" type="date" bind:value={form.payload.start_date} />
              </div>
              <div class="form-group">
                <label class="form-label">Tanggal Berakhir (Opsional)</label>
                <input class="input" type="date" bind:value={form.payload.end_date} />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Ruang Lingkup Kerjasama</label>
              <textarea class="textarea" rows="3" bind:value={form.payload.scope}></textarea>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <strong>Pasal / Poin Kesepakatan</strong>
              <button type="button" class="btn btn-outline btn-sm" on:click={addClause}>+ Tambah Poin</button>
            </div>
            {#each form.payload.clauses as clause, idx}
              <div style="display:flex; gap:8px; margin-bottom:8px; align-items:flex-start;">
                <span style="font-weight:700; padding-top:8px;">{idx + 1}.</span>
                <textarea class="textarea" rows="2" bind:value={form.payload.clauses[idx]}></textarea>
                <button type="button" class="btn btn-danger btn-sm" on:click={() => removeClause(idx)}>&times;</button>
              </div>
            {/each}
          </div>
        {/if}

        {#if form.letter_type !== 'SURAT_KERJASAMA'}
          <div class="form-group" style="margin-top:12px;">
            <label class="form-label">Penandatangan TTD (Link Otomatis dari Struktural)</label>
            <select class="select" bind:value={selectedSenderId} on:change={pickSender}>
              {#if structuralMembers.length === 0}
                <option value="">{form.sender_name} ({form.sender_title})</option>
              {:else}
                {#if !selectedSenderId && form.sender_name}
                  <option value="">{form.sender_name} ({form.sender_title || 'Penandatangan'})</option>
                {/if}
                {#each structuralMembers as sm}
                  <option value={String(sm.id)}>
                    [{sm.position_type === 'DIREKTUR' ? 'Direktur' : 'Pegawai'}] {sm.full_name} — {sm.position_title}
                  </option>
                {/each}
              {/if}
            </select>
            {#if form.sender_name}
              <div style="font-size:0.75rem; color:#2563eb; font-weight:600; margin-top:4px;">
                TTD: {form.sender_name} ({form.sender_title})
              </div>
            {/if}
          </div>
        {/if}

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline" on:click={() => (showModal = false)}>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan e-Surat</button>
        </div>
      </form>
    </div>
  </div>
{/if}

{#if previewLetter}
  <div class="modal-backdrop">
    <div class="modal-box wide print-sheet">
      <div class="modal-header no-print">
        <h3 class="modal-title">Pratinjau Cetak — {previewLetter.letter_number}</h3>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-primary btn-sm" on:click={() => window.print()}>Cetak / PDF</button>
          <button class="btn btn-outline btn-sm" on:click={() => (previewLetter = null)}>Tutup</button>
        </div>
      </div>

      <div class="letter-paper">
        <div class="kop-surat">
          <h2 style="margin:0; font-size:1.35rem;">{$companySettings.company_name}</h2>
          <div style="font-size:0.84rem; color:#334155;">{$companySettings.tagline}</div>
          <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
            {$companySettings.address} &bull; Telp: {$companySettings.phone} &bull; Email: {$companySettings.email}
          </div>
        </div>

        <div style="text-align:center; margin-bottom:18px;">
          <div style="font-size:1.15rem; font-weight:800; text-decoration:underline; letter-spacing:0.05em;">
            {previewLetter.letter_type === 'SURAT_JALAN'
              ? 'SURAT JALAN'
              : previewLetter.letter_type === 'SURAT_PENAWARAN'
              ? 'SURAT PENAWARAN HARGA'
              : 'SURAT PERJANJIAN KERJASAMA'}
          </div>
          <div style="font-size:0.88rem; font-weight:700;">Nomor: {previewLetter.letter_number}</div>
        </div>

        {#if previewLetter.letter_type === 'SURAT_JALAN'}
          <div class="meta-grid">
            <div>
              <div><strong>Kepada Yth:</strong> {previewLetter.recipient_name}</div>
              <div>{previewLetter.recipient_address}</div>
              <div>Telp: {previewLetter.recipient_phone || '-'}</div>
            </div>
            <div>
              <div><strong>Tanggal:</strong> {formatDateID(previewLetter.letter_date)}</div>
              <div><strong>Driver / Kurir:</strong> {previewLetter.payload.driver_name || '-'}</div>
              <div><strong>No. Kendaraan:</strong> {previewLetter.payload.vehicle_number || '-'}</div>
            </div>
          </div>

          <p style="font-size:0.9rem;">Mohon diterima barang-barang berikut sesuai pesanan:</p>
          <table style="border:1px solid #cbd5e1;">
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Barang</th>
                <th style="text-align:center;">Jumlah</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {#each previewLetter.payload.items || [] as item, i}
                <tr>
                  <td>{i + 1}</td>
                  <td>{item.name}</td>
                  <td style="text-align:center;">{item.qty} {item.unit}</td>
                  <td>{item.note || '-'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          <p style="font-size:0.86rem; margin-top:12px;">{previewLetter.payload.delivery_note || ''}</p>

          <div class="sign-row">
            <div class="sign-col">
              <div>Penerima,</div>
              <div class="sign-space"></div>
              <div>( ............................ )</div>
            </div>
            <div class="sign-col">
              <div>Pengirim / Driver,</div>
              <div class="sign-space"></div>
              <div>( {previewLetter.payload.driver_name || '............................'} )</div>
            </div>
            <div class="sign-col">
              <div>Hormat Kami,</div>
              <div class="sign-space"></div>
              <div style="font-weight:800; text-decoration:underline;">{previewLetter.sender_name || $companySettings.leader_name}</div>
              <div style="font-size:0.8rem; color:#64748b;">{previewLetter.sender_title || $companySettings.leader_title}</div>
            </div>
          </div>

        {:else if previewLetter.letter_type === 'SURAT_PENAWARAN'}
          <div style="display:flex; justify-content:space-between; font-size:0.9rem; margin-bottom:16px;">
            <div>
              <div><strong>Nomor:</strong> {previewLetter.letter_number}</div>
              <div><strong>Lampiran:</strong> {previewLetter.attachment}</div>
              <div><strong>Perihal:</strong> {previewLetter.subject}</div>
            </div>
            <div>{$companySettings.city}, {formatDateID(previewLetter.letter_date)}</div>
          </div>

          <div style="margin-bottom:14px; font-size:0.9rem;">
            <div>Kepada Yth,</div>
            <div><strong>{previewLetter.recipient_title} {previewLetter.recipient_name}</strong></div>
            <div>{previewLetter.recipient_address}</div>
          </div>

          <p style="white-space:pre-line; font-size:0.9rem; line-height:1.6;">{previewLetter.payload.opening}</p>

          <table style="border:1px solid #cbd5e1; margin:12px 0;">
            <thead>
              <tr>
                <th>No</th>
                <th>Uraian Penawaran</th>
                <th style="text-align:center;">Qty</th>
                <th style="text-align:right;">Harga Satuan</th>
                <th style="text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {#each previewLetter.payload.items || [] as item, i}
                <tr>
                  <td>{i + 1}</td>
                  <td>{item.name}</td>
                  <td style="text-align:center;">{item.qty} {item.unit}</td>
                  <td style="text-align:right;">{formatRupiah(item.price)}</td>
                  <td style="text-align:right; font-weight:700;">{formatRupiah(Number(item.qty || 0) * Number(item.price || 0))}</td>
                </tr>
              {/each}
              <tr>
                <td colspan="4" style="text-align:right; font-weight:800;">TOTAL PENAWARAN</td>
                <td style="text-align:right; font-weight:800;">
                  {formatRupiah((previewLetter.payload.items || []).reduce((s, x) => s + Number(x.qty || 0) * Number(x.price || 0), 0))}
                </td>
              </tr>
            </tbody>
          </table>

          <div style="font-size:0.86rem; margin:10px 0;">
            <div><strong>Masa Berlaku:</strong> {previewLetter.payload.validity}</div>
            <div style="white-space:pre-line; margin-top:4px;"><strong>Syarat &amp; Ketentuan:</strong><br />{previewLetter.payload.terms}</div>
          </div>

          <p style="white-space:pre-line; font-size:0.9rem; line-height:1.6;">{previewLetter.payload.closing}</p>

          <div style="display:flex; justify-content:flex-end; margin-top:24px;">
            <div class="sign-col">
              <div>Hormat Kami,</div>
              <div style="font-size:0.82rem; color:#475569;">{$companySettings.company_name}</div>
              <div class="sign-space"></div>
              <div style="font-weight:800; text-decoration:underline;">{previewLetter.sender_name}</div>
              <div style="font-size:0.82rem;">{previewLetter.sender_title}</div>
            </div>
          </div>

        {:else}
          <p style="font-size:0.9rem; line-height:1.6;">
            Pada hari ini, tanggal <strong>{formatDateID(previewLetter.letter_date)}</strong>, bertempat di <strong>{$companySettings.city}</strong>, kami yang bertanda tangan di bawah ini:
          </p>

          <div class="party-box">
            <div><strong>1. PIHAK PERTAMA:</strong> {previewLetter.payload.party1_name} ({previewLetter.payload.party1_title}), bertindak untuk dan atas nama <strong>{previewLetter.payload.party1_company}</strong>.</div>
            <div style="margin-top:6px;"><strong>2. PIHAK KEDUA:</strong> {previewLetter.payload.party2_name || previewLetter.recipient_title} ({previewLetter.payload.party2_title}), bertindak untuk dan atas nama <strong>{previewLetter.payload.party2_company || previewLetter.recipient_name}</strong>, beralamat di {previewLetter.recipient_address}.</div>
          </div>

          <p style="font-size:0.9rem; line-height:1.6;">
            Kedua belah pihak sepakat untuk mengikatkan diri dalam perjanjian kerja sama mengenai <strong>{previewLetter.subject}</strong> dengan ketentuan sebagai berikut:
          </p>

          <div style="font-size:0.9rem; margin-bottom:10px;">
            <strong>Ruang Lingkup:</strong> {previewLetter.payload.scope}<br />
            <strong>Jangka Waktu:</strong> Mulai {formatDateID(previewLetter.payload.start_date)}
            {#if previewLetter.payload.end_date} sampai {formatDateID(previewLetter.payload.end_date)}{/if}
          </div>

          <ol style="font-size:0.9rem; line-height:1.65; padding-left:20px;">
            {#each previewLetter.payload.clauses || [] as cl}
              <li>{cl}</li>
            {/each}
          </ol>

          <p style="font-size:0.88rem;">Demikian surat perjanjian kerjasama ini dibuat rangkap 2 (dua) bermaterai cukup dan mempunyai kekuatan hukum yang sama.</p>

          <div class="sign-row" style="justify-content:space-around;">
            <div class="sign-col">
              <div><strong>PIHAK PERTAMA</strong></div>
              <div style="font-size:0.8rem;">{previewLetter.payload.party1_company}</div>
              <div class="sign-space"></div>
              <div style="font-weight:800; text-decoration:underline;">{previewLetter.payload.party1_name}</div>
              <div style="font-size:0.8rem;">{previewLetter.payload.party1_title}</div>
            </div>
            <div class="sign-col">
              <div><strong>PIHAK KEDUA</strong></div>
              <div style="font-size:0.8rem;">{previewLetter.payload.party2_company || previewLetter.recipient_name}</div>
              <div class="sign-space"></div>
              <div style="font-weight:800; text-decoration:underline;">{previewLetter.payload.party2_name || previewLetter.recipient_title}</div>
              <div style="font-size:0.8rem;">{previewLetter.payload.party2_title}</div>
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .sub-section {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 14px;
    margin: 10px 0;
  }

  .letter-paper {
    background: #fff;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    padding: 28px;
  }

  .kop-surat {
    text-align: center;
    padding-bottom: 14px;
    border-bottom: 3px double #0f172a;
    margin-bottom: 18px;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    background: #f8fafc;
    padding: 12px 14px;
    border-radius: 8px;
    font-size: 0.88rem;
    margin-bottom: 14px;
  }

  .party-box {
    background: #f8fafc;
    border-left: 4px solid #2563eb;
    padding: 12px 14px;
    font-size: 0.9rem;
    line-height: 1.55;
    margin: 10px 0;
  }

  .sign-row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    margin-top: 32px;
  }

  .sign-col {
    text-align: center;
    min-width: 180px;
    font-size: 0.88rem;
  }

  .sign-space {
    height: 64px;
  }
</style>
