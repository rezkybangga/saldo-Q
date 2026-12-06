# Saldo-Q

Aplikasi manajemen bisnis, akuntansi, stok material stone crusher & timbangan, monitoring armada truk & driver, relasi & peta lokasi, dokumen transaksi, gallery bukti pengerjaan, dan e-Surat berbasis **Golang**, **Next.js 14 (React 18 + Tailwind CSS + shadcn/ui)**, dan **SQL** (SQLite lokal & PostgreSQL/MySQL untuk Vercel/Cloud).

## Fitur Utama

1. **Autentikasi & Login**
   - Login menggunakan **Username & Password** (disertai pendaftaran akun baru & ganti password).
   - Login menggunakan **Google / Gmail (OAuth 2.0)**.
   - Akun bawaan awal: `admin` / `admin123` (segera ubah setelah login pertama).
2. **Navigasi Sidebar Beranimasi & Alert Transaksi**
   - Menu navigasi penuh di **Sidebar** (bisa diciutkan di desktop dan slide-drawer di mobile).
   - Setiap menu memiliki **animasi interaktif saat disentuh / di-hover / diklik**.
   - **Alert Sukses & Gagal** otomatis muncul di setiap transaksi (simpan, ubah, hapus, upload, login, ekspor).
3. **Akuntansi & Buku Kas**
   - Dashboard ringkasan: Saldo Kas & Bank, Pemasukan, Pengeluaran, Laba/Rugi Bersih, Grafik Arus Kas Bulanan.
   - Jurnal transaksi Debit/Kredit (`INCOME`, `EXPENSE`, `TRANSFER`), Daftar Akun Perkiraan (COA), Laporan Laba Rugi, dan Ekspor CSV.
4. **Data Pelanggan, Vendor & Instansi (+ Kategori Baru & Maps)**
   - Kategori bawaan: `Pelanggan`, `Vendor`, `Instansi`, serta mendukung **tambah kategori baru** dengan warna label kustom.
   - Alamat lengkap, nomor telepon/WA, email, PIC, dan **input lokasi Maps** (peta interaktif klik-untuk-pin, deteksi GPS lokasi saat ini, serta auto-ekstrak koordinat dari link Google Maps).
5. **Nota, Invoice & Kwitansi**
   - Pembuatan **Nota**, **Invoice** (dengan diskon & PPN), dan **Kwitansi** (dengan **Terbilang** Bahasa Indonesia otomatis).
   - Tombol **Tandai Lunas** yang dapat langsung mencatat pemasukan ke Akuntansi.
   - Tampilan cetak PDF siap print (`@media print`).
6. **Gallery Bukti Foto Pengerjaan**
   - Upload bukti foto pengerjaan lengkap dengan tanggal, lokasi, relasi terkait, dan **keterangan deskripsi foto**.
   - Grid gallery, lightbox ukuran penuh, edit deskripsi, dan hapus foto.
7. **e-Surat Digital**
   - Mendukung pembuatan dan cetak resmi untuk **Surat Jalan**, **Surat Penawaran**, dan **Surat Kerjasama**.

---

## Menjalankan di Lokal (SQLite)

Prasyarat: **Go 1.22+**, **Node.js 18+**, dan **Git**.

```powershell
Copy-Item .env.example .env
go mod tidy
go run ./cmd/server
```

Di terminal baru:
```powershell
cd frontend
npm install
npm run dev
```

Buka **`http://localhost:3000`** di browser. (Atau jalankan `.\run-dev.ps1`).

---

## Upload ke GitHub (`rezkybangga@gmail.com`)

Sudah disediakan script otomatis [upload-github.ps1](upload-github.ps1):

1. Buat repository kosong baru di [https://github.com/new](https://github.com/new) (misal: `saldo-q`, jangan centang *Add a README*).
2. Jalankan di PowerShell:
   ```powershell
   .\upload-github.ps1
   ```
   Script akan memeriksa Git (dan menawarkan instalasi via `winget` jika belum ada), mengatur `user.name = rezkybangga` dan `user.email = rezkybangga@gmail.com`, melakukan commit, dan `git push -u origin main`.

Atau secara manual:
```powershell
git init
git config user.name "rezkybangga"
git config user.email "rezkybangga@gmail.com"
git add .
git commit -m "Initial commit: Saldo-Q Golang + Svelte + SQL"
git branch -M main
git remote add origin https://github.com/rezkybangga/saldo-q.git
git push -u origin main
```

---

## Deploy ke Vercel (Frontend Svelte + Backend Go Serverless + SQL TiDB Cloud / PostgreSQL)

Proyek ini sudah dilengkapi [vercel.json](vercel.json) dan mendukung **TiDB Cloud (MySQL)** maupun **PostgreSQL** (`Neon`, `Supabase`, `Vercel Postgres`):

1. Buat cluster gratis di [TiDB Cloud](https://tidbcloud.com) *(atau PostgreSQL di [Neon](https://neon.tech))*, lalu salin connection string-nya:
   - TiDB Cloud: `mysql://USER:PASSWORD@gateway01....tidbcloud.com:4000/test?tls=true`
   - PostgreSQL: `postgres://user:password@host:5432/dbname?sslmode=require`
   *(Opsional: file [001_init_mysql.sql](internal/db/migrations/001_init_mysql.sql) juga bisa di-import langsung di TiDB Cloud SQL Editor.)*
2. Buka [https://vercel.com/new](https://vercel.com/new) lalu **Import** repository GitHub `saldo-Q` Anda.
3. Di menu **Environment Variables** pada Vercel, tambahkan:
   - `DATABASE_URL` = connection string TiDB Cloud (`mysql://...`) atau PostgreSQL (`postgres://...`)
   - `SESSION_SECRET` = string acak panjang (minimal 32 karakter)
   - *(Opsional untuk Login Google Gmail)*:
     - `GOOGLE_CLIENT_ID` = Client ID dari Google Cloud Console
     - `GOOGLE_CLIENT_SECRET` = Client Secret dari Google Cloud Console
     - `GOOGLE_REDIRECT_URL` = `https://NAMA-PROJECT-ANDA.vercel.app/api/auth/google/callback`
4. Klik **Deploy**. Semua tabel SQL dan akun admin default (`admin` / `admin123`) akan dibuat otomatis saat pertama diakses.
