# KK Fishing Backend

Backend REST API untuk aplikasi **KK Fishing** — manajemen kolam ikan, pemesanan kantin, dan booking.

## Tech Stack

- Node.js 20+
- Express.js
- PostgreSQL + Sequelize
- JWT (Access + Refresh Token)
- bcrypt
- express-validator
- dotenv

## Setup

```powershell
# 1. Install dependencies
npm install

# 2. Setup PostgreSQL (pakai docker-compose atau instal lokal)
docker compose up -d

# 3. Setup environment
copy .env.example .env
# isi DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET, dll.

# 4. Run
npm run dev
```

Server berjalan di `http://localhost:3000`.

## API Endpoints

| Method | Path | Deskripsi | Auth |
|---|---|---|---|
| GET | `/api/health` | Cek server + DB | — |
| POST | `/api/auth/register` | Registrasi customer | — |
| POST | `/api/auth/login` | Login | — |
| POST | `/api/auth/refresh` | Refresh access token (token lama diputar/dihapus) | — |
| POST | `/api/auth/logout` | Cabut refresh token milik pengguna yang login | Bearer |
| GET | `/api/profile` | Profil user | Bearer |
| GET | `/api/kolam?search=&status=` | Daftar kolam (cari nama/jenis ikan, filter status) | — |
| POST | `/api/kolam` | Tambah kolam (harga, durasi, sistem SESI/KILOAN) | Bearer ADMIN |
| PUT | `/api/kolam/:id` | Update kolam (harga, durasi, sistem ikut) | Bearer ADMIN |
| DELETE | `/api/kolam/:id` | Hapus kolam | Bearer ADMIN |
| GET | `/api/kolam/:kolamId/sesi` | Jadwal sesi mancing satu kolam | — |
| GET | `/api/kolam/:id/ketersediaan?tanggal=` | Jam sesi / jam buka-tutup + jumlah terisi + sisa kuota | — |
| POST | `/api/kolam/:kolamId/sesi` | Tambah sesi (mis. Sesi 1 14:00–17:00) | Bearer ADMIN |
| PUT | `/api/kolam/:kolamId/sesi/:id` | Ubah jam / nama / aktif sesi | Bearer ADMIN |
| DELETE | `/api/kolam/:kolamId/sesi/:id` | Hapus sesi | Bearer ADMIN |
| GET | `/api/bookings?search=&status=&tanggal=` | Daftar booking (ADMIN: kode/nama customer/nama kolam; CUSTOMER: hanya miliknya) | Bearer |
| POST | `/api/bookings` | Buat booking (`total_harga` dihitung server: SESI = tarif per sesi, KILOAN = 0) | Bearer |
| PATCH | `/api/bookings/:id/status` | Update status booking (alur dijaga: PENDING → DISETUJUI → BERLANGSUNG → SELESAI; PENDING/DISETUJUI → DIBATALKAN) | Bearer ADMIN |
| PATCH | `/api/bookings/:id/cancel` | Batalkan booking (role: customer=PENDING, admin=PENDING/DISETUJUI, kasir=403) | Bearer ADMIN/CUSTOMER |
| GET | `/api/kategori?search=` | Daftar kategori kantin (cari nama) | — |
| POST | `/api/kategori` | Tambah kategori | Bearer ADMIN |
| GET | `/api/produk?search=&kategoriId=&aktif=` | Daftar produk kantin (cari nama, filter kategori/status) | — |
| POST | `/api/produk` | Tambah produk | Bearer ADMIN |
| GET | `/api/keranjang` | Lihat keranjang **milik sendiri** (user dari token) | Bearer CUSTOMER |
| POST | `/api/keranjang` | Tambah ke keranjang (stok dicek) | Bearer CUSTOMER |
| PATCH | `/api/keranjang/:id` | Ubah jumlah item milik sendiri | Bearer CUSTOMER |
| DELETE | `/api/keranjang/:id` | Hapus item milik sendiri | Bearer CUSTOMER |
| GET | `/api/pesanan` | Daftar pesanan | Bearer |
| POST | `/api/pesanan/from-cart` | Buat pesanan dari keranjang — `nomorLapak` wajib 1..kapasitas, `kolamId` diturunkan dari booking, stok terkurangi atomik | Bearer |
| PATCH | `/api/pesanan/:id/status` | Update status pesanan | Bearer ADMIN/KASIR |
| PATCH | `/api/pesanan/:id/cancel` | Batalkan pesanan sebelum DIPROSES + kembalikan stok | Bearer KASIR |
| GET | `/api/transaksi` | Daftar transaksi + filter `status`, `metodeBayar`, `dari`, `sampai` | Bearer ADMIN |
| GET | `/api/transaksi/:id` | Detail transaksi | Bearer ADMIN |
| POST | `/api/transaksi` | Catat transaksi untuk **pesanan ATAU booking** (total dihitung server; booking KILOAN wajib `beratKg` > 0 → total = berat × harga/kg) | Bearer ADMIN |
| PATCH | `/api/transaksi/:id/status` | Tandai `LUNAS` / `BELUM_LUNAS` (isi `dibayar_pada`) | Bearer ADMIN |
| POST | `/api/transaksi/:id/bukti` | Upload bukti bayar (JPEG/PNG maks 2 MB, hanya TRANSFER) | Bearer ADMIN |
| GET | `/api/transaksi/:id/bukti` | Lihat file bukti bayar | Bearer ADMIN |
| GET | `/api/users` | Daftar akun staf (filter `role`, `cari`, `aktif`) | Bearer ADMIN |
| GET | `/api/users/:id` | Detail akun staf | Bearer ADMIN |
| POST | `/api/users` | Buat akun staf (ADMIN/KASIR) | Bearer ADMIN |
| PUT | `/api/users/:id` | Ubah akun staf (nama/email/role/password) | Bearer ADMIN |
| PATCH | `/api/users/:id/nonaktifkan` | Nonaktifkan akun (login ditolak) | Bearer ADMIN |
| PATCH | `/api/users/:id/aktifkan` | Aktifkan kembali akun | Bearer ADMIN |
| GET | `/api/dashboard` | Ringkasan admin (pendapatan hari ini/bulan ini, belum lunas, booking pending, pesanan berjalan, jumlah kolam/produk/staf) | Bearer ADMIN |
| GET | `/api/laporan/ringkasan?dari=&sampai=` | Ringkasan pendapatan rentang tanggal (default bulan berjalan) | Bearer ADMIN |
| GET | `/api/laporan/pendapatan?dari=&sampai=&grup=hari\|bulan&metodeBayar=` | Laporan pendapatan per periode + rincian transaksi LUNAS | Bearer ADMIN |
| GET | `/api/profile` | Profil user yang login (semua role) | Bearer |
| PUT | `/api/profile` | Ubah **name saja** (email & role 400) | Bearer |
| GET | `/api/customers?cari=` | Daftar/cari customer — read-only | Bearer ADMIN |
| GET | `/api/customers/:id` | Detail customer | Bearer ADMIN |
| POST | `/api/produk/:id/foto` | Upload foto produk (JPEG/PNG maks 2 MB) | Bearer ADMIN |
| GET | `/uploads/produk/<file>` | File foto produk (statis, untuk Android) | — |
| GET | `/uploads/transaksi/<file>` | File bukti bayar (statis, untuk Android) | — |

> Transaksi hanya untuk **ADMIN** (KASIR & CUSTOMER 403). Tidak ada endpoint ubah nominal atau hapus transaksi.

## Tabel (10)

`users, refresh_tokens, kolam, booking, kategori, produk_kantin, pesanan, detail_pesanan, transaksi, keranjang_belanja`.

> `hasil_pancing` di-drop (backup: tabel `hasil_pancing_backup`, 0 baris). Enum `pesanan.status` memakai `DIBATALKAN`.
>
> Struktur kolom lengkap tiap tabel (setara `\d`): [`docs/schema-database.md`](docs/schema-database.md) — dibuat ulang dengan `node scripts/describe-db.js`.

## Akun & Data Demo

Ada dua cara mendapatkan akun ADMIN/KASIR:

1. **Seed cepat (paling gampang)**
   ```powershell
   cd "D:/COOLYEAh/SEMESTER 5/PAM/KK-Fishing-Backend"
   npm run seed        # idempotent, aman dijalankan berulang, ditolak di NODE_ENV=production
   ```
   Membuat: 1 ADMIN, 1 KASIR, kolam **Galatama Lele** (SESI, Rp100.000/sesi, 2 sesi harian) dan
   **Ikan Mas Kiloan** (KILOAN, Rp35.000/kg, 08:00–23:00), 2 kategori, 5 produk kantin.
   Upsert berdasarkan `kode`, jadi DB development yang sudah ada ikut terbarui.
   Kolam lama yang tidak dipakai (mis. KF002 "Kolam Lele B") dibersihkan dengan
   `npm run dev:cleanup` (khusus development; mencetak jumlah baris dulu, satu transaksi).
   Kredensial staf **diambil dari `.env`** (tidak ada password di kode maupun di repo):
   ```
   ADMIN_EMAIL=...   ADMIN_PASSWORD=...
   KASIR_EMAIL=...   KASIR_PASSWORD=...
   ```
   Seed bersifat idempotent dan menyinkronkan password dari `.env` — kalau lupa password,
   ubah `.env` lalu jalankan `npm run seed` lagi.
   Harga & kapasitas di seed adalah **CONTOH** (Galatama Lele Rp50.000/jam, Ikan Mas
   Kiloan Rp35.000/kg) dan bisa diubah Admin lewat aplikasi.
2. **Lewat aplikasi** — daftar di layar Register selalu menjadi CUSTOMER. Akun ADMIN/KASIR
   dibuat oleh ADMIN di menu **Akun Staf** (atau `POST /api/users`).

## Status Per Hari

| Hari | Fitur | Status |
|---|---|---|
| 6 | Setup database (PostgreSQL + Sequelize + User model) | ✅ |
| 7 | Register/login API + refresh token | ✅ |
| 8 | JWT middleware + admin routes | ✅ |
| 9 | Profile + Kolam CRUDS | ✅ |
| 10 | Booking API | ✅ |
| 11 | Canteen (Kategori + Produk + Keranjang) | ✅ |
| 12 | Integrated orders (pesanan from cart) | ✅ |
| 13 | Transaksi (versi awal) | ✅ |
| 14 | Testing + README + final audit | ✅ |
| 19 | Fase 1: hak akses per role, stok atomik, hapus hasil pancing | ✅ |
| 20 | Fase 2: transaksi admin (skema baru, endpoint, 55 tes) | ✅ |
| 21 | Koreksi RBAC: status booking hanya ADMIN, batal pesanan hanya KASIR, status transaksi tidak mundur, pengaman DB tes | ✅ |
| 22 | CRUDS akun staf (ADMIN/KASIR) + kode otomatis + tes (82 tes) | ✅ |
| 23 | Fase 3: dashboard + laporan pendapatan dari transaksi LUNAS, filter tanggal/metode, grup hari/bulan (98 tes) | ✅ |
| 24 | Fase 4: akun staf + customer read-only, profil (ubah nama), upload foto produk & bukti bayar via `/uploads` (138 tes) | ✅ |
| 25 | Detail kolam: `durasi_jam` (durasi per sesi), validasi jenis pemancingan/lapak/harga/durasi + 17 tes baru (155 tes) | ✅ |
| 26 | Sistem kolam SESI/KILOAN + jadwal sesi mancing yang ditentukan admin (`sesi_kolam`) + aturan booking per sesi (183 tes) | ✅ |
| 27 | Jam operasional kolam KILOAN (`jam_buka`/`jam_tutup`), aturan waktu booking WIB, kuota sesi + endpoint ketersediaan, seed kredensial dari `.env` (208 tes) | ✅ |
| 28 | Data usaha final: harga SESI **per sesi** (Rp100.000, total booking = kolam.harga), seed canonical 2 kolam, skrip `npm run dev:cleanup` untuk KF002 (211 tes) | ✅ |
| 29 | Fase 5 — uji menyeluruh: smoke test HTTP 90 pemeriksaan (90 PASS), 4 cacat diperbaiki (logout mencabut refresh token, alur status booking, keranjang wajib login + milik sendiri, route tak dikenal 404), koleksi Postman 68 request, final audit (229 tes) | ✅ |
| 30 | Review Fase 5 — transaksi KILOAN berbasis `berat_kg` (+ trigger DB), pencarian/filter booking, `pesanan.nomor_lapak` wajib, SEC-5 pesan 500 generik, pencarian kolam/kategori/produk, hapus kolam 409 & produk nonaktif, matriks CRUDS 5 fitur (271 tes, smoke 103, Postman 73) | ✅ |
| 31 | **RBAC versi 3** — KASIR menerima pembayaran (ubah status booking/pesanan + semua endpoint transaksi, `dicatat_oleh`), ADMIN hanya dashboard/laporan/data master, transaksi otomatis (SESI saat Mulai, KILOAN saat Selesai + `berat_kg`, pesanan saat SELESAI, `metode_bayar` nullable), rename `transaksi.admin_id` → `dicatat_oleh`, `deretHarian` pada laporan pendapatan (default 7 hari, maks 90) (294 tes, smoke 109, Postman 82) | ✅ |

## Pengujian Menyeluruh (Fase 5)

Dua lapis pengujian, keduanya dijalankan sungguhan (bukan simulasi):

**A. Automated (Jest + supertest, database `kk_fishing_test`)**

```bash
npm test
```
Keluaran terakhir: **18 suite, 294 tes lulus** (229 tes Fase 5 + 42 tes review Fase 5: `fase5b.test.js` 24, `menu.test.js` 16, tes hapus/search kolam 2).

**B. Smoke test HTTP nyata (server hidup + DB terpisah)**

```bash
# terminal 1 (backend, DB tes)
DB_NAME=kk_fishing_test PORT=3005 node server.js
# terminal 2
DB_NAME=kk_fishing_test node scripts/seed-dev.js
BASE_URL=http://localhost:3005/api node scripts/smoke-fase5.js
```
Keluaran terakhir: **103 pemeriksaan, 103 PASS, 0 FAIL** — mencakup auth/refresh/logout, CRUDS kolam + sesi + ketersediaan, booking SESI & KILOAN (termasuk penolakan), kategori, produk + upload foto, keranjang, pesanan dari keranjang, transaksi (+status LUNAS & penolakan mundur), dashboard & laporan, akun staf & customer, file statis, dan matriks role (401 tanpa token, 403 role salah).

**C. Koleksi Postman** — `docs/postman/KK-Fishing.postman_collection.json` (13 folder, 73 request) + `docs/postman/KK-Fishing.postman_environment.json`.
Impor kedua file di Postman → pilih environment "KK Fishing — lokal" → isi `adminEmail/adminPassword/kasirEmail/kasirPassword` dari `.env` → jalankan folder 00 → 01 (mengisi token otomatis) → folder lainnya.
Kredensial tidak ditulis di koleksi/environment (variabel dikosongkan) sesuai SEC-2.

## Catatan

- `kode` (KF001, KP001, dll) terpisah dari auto-increment `id`.
- Fase 5 memperbaiki 4 cacat hasil uji menyeluruh: (1) `POST /api/auth/logout` belum ada sehingga refresh token tidak tercabut (REQ-AUTH-7); (2) `PATCH /api/bookings/:id/status` menerima lompatan status apa pun (REQ-BKG-9); (3) `/api/keranjang` tanpa auth dan `userId` diambil dari body sehingga keranjang semua user terbaca (SEC-3/RBAC-4); (4) `routes/laporan.js` memasang guard `router.use` di `/api` sehingga path tak dikenal dibalas 403, bukan 404 (SRS 4.4).
- Token Access: 15 menit. Refresh Token: 7 hari.
- Role: CUSTOMER, ADMIN, KASIR. Tulis kolam/produk/kategori: **Admin saja** (kasir 403).
- Status booking: PENDING → DISETUJUI → BERLANGSUNG → SELESAI / DIBATALKAN.
- Status pesanan: PENDING → DITERIMA → DIPROSES → SIAP_DIANTAR → SELESAI, atau **DIBATALKAN** (hanya lewat `/cancel`, stok kembali).
- Stok: create & cancel pesanan memakai transaksi DB + `SELECT ... FOR UPDATE` (stok tidak negatif).
- Tarif kolam: `kolam.harga` (per jam). Booking menyimpan snapshot `booking.total_harga` = harga x durasi, dihitung server.
- Transaksi (Fase 2): tepat salah satu `pesanan_id` / `booking_id` (CHECK `chk_transaksi_target`), satu pesanan/booking hanya boleh satu transaksi (unique index parsial), `metode_bayar` TUNAI/TRANSFER, `status` BELUM_LUNAS/LUNAS, `total_bayar` dari server, `dibayar_pada` diisi saat LUNAS (dasar laporan pendapatan), `bukti_bayar` path file lokal di `uploads/transaksi/` (opsional, hanya TRANSFER).
- `transaksi.kode` (TRX001, dst) diisi otomatis oleh API setelah insert; kolomnya nullable karena mengikuti `id`.
- Tidak ada uploads/ .env atau backups/ di repo — semuanya di `.gitignore`.
- Akun staf (Fase 2 tahap lanjut): `GET/POST/PUT /api/users`, `PATCH /api/users/:id/nonaktifkan|aktifkan` — ADMIN saja. Hanya role ADMIN/KASIR yang dikelola; customer mendaftar sendiri lewat `/api/auth/register`. Akun nonaktif ditolak login (403). Admin tidak bisa menonaktifkan/mengubah role akunnya sendiri.
- Refresh token memakai `jti` acak supaya dua login pada detik yang sama tidak bentrok di unique constraint.
- **Detail kolam (dikelola ADMIN):** `jenisIkan` (jenis pemancingan), `kapasitas` (jumlah lapak),
  `harga` (**SESI = tarif per sesi per peserta**, **KILOAN = tarif per kg**), `durasiJam`
  (durasi standar satu sesi, 1–24 jam). `POST`/`PUT /api/kolam`
  memvalidasi keempatnya; `durasi_jam` punya CHECK constraint DAN validasi di controller.
  `booking.total_harga` untuk SESI = `kolam.harga` (TIDAK dikali durasi), snapshot saat booking dibuat.
- **Sistem kolam & jadwal sesi (Fase: jadwal mancing):** `kolam.sistem` = `SESI` (jadwal sesi tetap
  yang ditentukan admin) atau `KILOAN` (buka terus, tarif per kg, pembayaran ditimbang di kasir).
  - Kolam `SESI` yang sudah punya sesi aktif **wajib** booking dengan `sesiId`; jam booking diambil
    dari sesi (jam kiriman klien diabaikan), total = `kolam.harga` × durasi sesi.
  - Sesi aktif tidak boleh bertabrakan (divalidasi di controller, bukan hanya constraint).
  - Satu customer tidak boleh punya dua booking di sesi + tanggal yang sama.
  - Kolam `KILOAN`: `jam_buka`/`jam_tutup` wajib (CHECK di DB), `sesi_id` tidak dipakai,
    `jam_mulai` (jam kedatangan) opsional dan harus di dalam jam operasional, `jam_selesai` NULL,
    `total_harga = 0` (bayar per kg di kasir). Booking hari ini setelah `jam_tutup` ditolak.
  - Semua aturan waktu memakai **Asia/Jakarta (WIB)** dan bisa dibekukan di tes lewat `WAKTU_UJI`.
  - Kuota sesi: `sesi_kolam.kuota` (NULL = `kolam.kapasitas`, 0 = tanpa batas); sesi penuh ditolak.
  - `GET /api/kolam/:id/ketersediaan?tanggal=` mengembalikan jam sesi / jam buka-tutup,
    `terisi`, `sisaKuota`, `bisaDipesan`, dan `alasan` (mis. "sesi sudah dimulai").
  - **Perubahan perilaku:** kolam sistem SESI **wajib** `sesiId`, jalur booking manual lama
    dihapus. Kolam lama tanpa jadwal sesi (mis. KF002 di DB dev) harus diberi sesi oleh Admin.
  - Catatan lengkap: `docs/perubahan-sesi-kiloan.md`.
- **GET /api/kolam tetap publik (tanpa token)** — dipakai layar Booking customer untuk memilih kolam.
- **Penamaan endpoint akun (Fase 4):** akun staf tetap di `/api/users` (sudah dipakai Android + 17 tes, sesuai pola `/api/<resource>`), daftar customer baru di `/api/customers`. Tidak dibuat alias `/api/staff` supaya tidak ada dua route untuk fungsi yang sama.
- **Akun nonaktif:** login ditolak 403, dan `POST /api/auth/refresh` juga 403 + refresh token dihapus (sesi tidak bisa diperpanjang).
- **Profil:** `PUT /api/profile` hanya mengubah `name`; `email`/`role`/`kode` ditolak 400. Tidak ada kolom nomor_hp/foto di tabel users.
- **Upload file:** `uploads/produk/` (foto produk) dan `uploads/transaksi/` (bukti bayar), nama file diacak, hanya JPEG/PNG maks 2 MB, dan dilayani statis di `/uploads/...` agar Android bisa menampilkan gambar. Konsekuensi: file bisa diakses tanpa token (nama file tidak bisa ditebak) — cukup untuk demo lokal, bukan untuk produksi.
