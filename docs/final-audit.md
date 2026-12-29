# Final Audit Status - Hari 17 (diperbarui Hari 19: Fase 1, Hari 20: Fase 2)

## Backend

| # | Requirement | Status | Catatan |
|---|---|---|---|
| 1 | JWT Access + Refresh Token | ✅ | Auth middleware + refreshToken model |
| 2 | Role-based authorization (CUSTOMER/ADMIN/KASIR) | ✅ | middleware/role.js |
| 3 | REST API JSON | ✅ | Express + Express-validator |
| 4 | PostgreSQL + Sequelize | ✅ | config/database.js |
| 5 | 10 table (users, refresh_tokens, kolam, booking, kategori, produk_kantin, pesanan, detail_pesanan, transaksi, keranjang_belanja) | ✅ | models/ — `hasil_pancing` di-drop (backup `hasil_pancing_backup` 0 baris) |
| 6 | CRUDS Kolam, Booking, Kategori, Produk (tulis = Admin saja) | ✅ | controllers/ — kasir 403 untuk tulis kolam/produk/kategori |
| 7 | Local file storage (uploads) | ✅ | uploads/ |
| 8 | Testing (jest + supertest, DB test `kk_fishing_test`) | ✅ | __tests__/ — role + stok atomik |

## Android

| # | Requirement | Status | Catatan |
|---|---|---|---|
| 1 | Jetpack Compose (no XML UI) | ✅ | seluruh UI di Compose |
| 2 | MVVM + Navigation Compose | ✅ | presentation/ + navigation/ |
| 3 | Login + Register | ✅ | presentation/auth/ |
| 4 | JWT Access + Refresh Token (DataStore) | ✅ | data/local/DataStore |
| 5 | Role-based authorization (backend) | ✅ | backend/middleware/role.js |
| 6 | 4+ entity (user, kolam, booking, kategori, produk, pesanan, transaksi) | ✅ | data/model/ — `hasil_pancing` dihapus |
| 7 | CRUDS (Kolam, Booking, Kategori, Produk) | ✅ | data/ + presentation/ — `hasil_pancing` dihapus |
| 8 | REST API JSON (Retrofit) | ✅ | data/remote/ |
| 9 | Local file storage | ✅ | uploads/ (backend) |
| 10 | 30+ commits (target 40-50) | ✅ | per-day commits |

## Fase 1 (Hari 19) — perbaikan hak akses & stok

- Booking cancel beda per role: customer=PENDING saja, admin=PENDING/DISETUJUI, kasir=403.
- Pesanan: create & cancel dalam satu transaksi + `SELECT ... FOR UPDATE` (stok tidak negatif/salah hitung); cancel hanya sebelum DIPROSES (stok kembali).
- Enum `pesanan.status`: `DIBATALKEN` → `DIBATALKAN` (migration + model); `PATCH /:id/status` ditolak untuk DIBATALKAN (pakai `/cancel`).
- Tes otorisasi & stok memakai DB `kk_fishing_test`.

## Fase 2 (Hari 20) — transaksi admin

| # | Requirement | Status | Bukti |
|---|---|---|---|
| 1 | Skema transaksi: pesanan **atau** booking (tepat salah satu) | ✅ | `chk_transaksi_target` (migration `20261228_fase2b`) + tes DB |
| 2 | `kolam.harga` + `booking.total_harga` = harga x durasi | ✅ | migration `20261228_fase2a`, `utils/bookingTotal.js`, tes "total = 50000 x 2 jam" |
| 3 | Metode bayar TUNAI / TRANSFER | ✅ | enum `enum_transaksi_metode_bayar`; metode lama ditolak 400 |
| 4 | Total dihitung server, klien tidak boleh kirim total | ✅ | tes "klien mengirim totalBayar -> 400" |
| 5 | Satu pesanan/booking hanya satu transaksi | ✅ | `ux_transaksi_pesanan`, `ux_transaksi_booking` + tes |
| 6 | Status BELUM_LUNAS / LUNAS + `dibayar_pada` saat LUNAS | ✅ | `PATCH /api/transaksi/:id/status` + tes |
| 7 | Admin catat/lihat/filter (status, metode, tanggal) | ✅ | `GET /api/transaksi?...` + tes filter |
| 8 | Bukti bayar opsional (JPEG/PNG maks 2 MB, penyimpanan lokal) | ✅ | `POST/GET /api/transaksi/:id/bukti`, folder `uploads/transaksi/` |
| 9 | Hanya ADMIN; KASIR & CUSTOMER 403 | ✅ | authorize('ADMIN') + tes role |
| 10 | Operasi multi-tabel dalam transaksi DB | ✅ | `sequelize.transaction()` + `FOR UPDATE` di create/tandai lunas |
| 11 | Tes | ✅ | `npm test` → 55 tes lulus (4 suite) |

Catatan jujur: layar transaksi di Android **belum** dikerjakan (menyusul terpisah setelah backend lolos tes), dan build Android tidak bisa dijalankan di environment backend ini (tidak ada JDK/Android SDK).

## Fase 3 (Hari 23) — dashboard & laporan pendapatan

| # | Requirement | Status | Bukti |
|---|---|---|---|
| 1 | Pendapatan hanya dari transaksi `LUNAS` | ✅ | `controllers/laporanController.js` — filter `status='LUNAS'` |
| 2 | Dasar waktu = `dibayar_pada` (bukan created_at) | ✅ | rentang `dibayar_pada >= dari AND < sampai+1hari` |
| 3 | Filter tanggal `dari`/`sampai` | ✅ | default bulan berjalan; validasi format + `dari <= sampai` (400) |
| 4 | Filter metode bayar TUNAI/TRANSFER | ✅ | `?metodeBayar=`; nilai lain 400 |
| 5 | Laporan per periode (hari/bulan) + rincian transaksi | ✅ | `?grup=hari\|bulan` → `perPeriode` + `transaksi` |
| 6 | Dashboard ringkas (hari ini, bulan ini, belum lunas, booking pending, pesanan berjalan, jumlah master) | ✅ | `GET /api/dashboard` |
| 7 | Hanya ADMIN | ✅ | `authorize('ADMIN')` + tes kasir/customer 403, tanpa token 401 |
| 8 | Data kosong tidak error | ✅ | rentang tanpa data → total 0, `perPeriode: []` |
| 9 | Tes otomatis | ✅ | `__tests__/laporan.test.js` — 16 tes; total suite 98 lulus |
| 10 | Uji integrasi HTTP nyata | ✅ | server `PORT=3999` + DB `kk_fishing_test`: dashboard 150000/2 trx, ringkasan Desember 150000, laporan Nov+Des 225000 (2 periode), kasir/customer 403, tanpa token 401, semua input salah 400 |

Catatan: dashboard menghitung "hari ini" memakai zona Asia/Jakarta (+07:00), jadi transaksi yang dibayar 00:00–07:00 WIB tetap masuk hari yang benar.

## Fase 4 (Hari 24) — akun staf, profil, penyimpanan file

| # | Requirement | Status | Bukti |
|---|---|---|---|
| 1 | CRUDS akun staf (ADMIN/KASIR), search nama/email | ✅ | `/api/users` (GET list/search, POST, PUT, PATCH nonaktifkan/aktifkan) |
| 2 | Password bcrypt, tidak pernah muncul di respons | ✅ | atribut dibatasi `ATTR`; dites "respons tidak memuat password_hash" |
| 3 | Email unik & validasi lengkap | ✅ | email unik di DB + cek duplikat 400, format 400, password < 8 → 400, role invalid → 400 |
| 4 | Admin tidak bisa menonaktifkan akunnya sendiri | ✅ | `PATCH /:id/nonaktifkan` 400 untuk id sendiri |
| 5 | Akun nonaktif: login & refresh ditolak | ✅ | login 403; refresh 403 + token dihapus (percobaan berikutnya 401) |
| 6 | Admin lihat/cari customer (read-only) | ✅ | `/api/customers` (+`?cari=`), POST/PUT/DELETE 404 |
| 7 | Kasir/customer 403, tanpa token 401 | ✅ | matriks role dites per endpoint |
| 8 | `GET`/`PUT /api/profile`, hanya name | ✅ | email/role 400; kolom users tidak ditambah |
| 9 | Foto produk (uploads/produk) + bukti bayar (uploads/transaksi) | ✅ | JPEG/PNG ≤2 MB, nama acak, path di DB, file lama dihapus |
| 10 | File dilayani lewat URL untuk Android | ✅ | `/uploads/...` statis (terbukti 200 + Content-Length 68, image/png) |
| 11 | Tes otomatis | ✅ | `npm test` → 138 tes lulus (10 suite) |
| 12 | Uji integrasi HTTP nyata | ✅ | profil GET/PUT (email/role 400, tanpa token 401), customers (403/404), upload foto (201 + URL 200), PDF 400, kasir 403, refresh akun nonaktif 403 |

## Fase 5 (Hari 29–30) — uji menyeluruh, Postman, CRUDS matrix, audit akhir

Status: **SESUAI** (ada bukti eksekusi), **DIUBAH SESUAI KEPUTUSAN** (menyimpang dari SRS karena keputusan pemilik proyek, bukan cacat), **BELUM SESUAI** (belum dikerjakan), **TIDAK BISA DIVERIFIKASI** (kode ada, tidak dapat dijalankan di environment agen — Android belum dibuild).

### Bukti pengujian (keluaran asli)

`npm test` (Jest + supertest, DB `kk_fishing_test`):

```
Test Suites: 17 passed, 17 total
Tests:       271 passed, 271 total
Time:        55 s
```

`npm run smoke:fase5` (server hidup, DB tes, HTTP nyata):

```
Total pemeriksaan: 103
PASS: 103
FAIL: 0
```

Koleksi Postman: `docs/postman/KK-Fishing.postman_collection.json` — 13 folder, **73 request**, token diisi otomatis dari folder 01; environment `KK-Fishing.postman_environment.json` tanpa kredensial (diisi dari `.env`).

### Matriks CRUDS (5 fitur) — endpoint + bukti tes

| Fitur | Create | Read | Update | Delete | Search |
|---|---|---|---|---|---|
| **Kolam** | `POST /api/kolam` — kolam.test.js: *"admin membuat kolam lengkap: jenis pemancingan, lapak, tarif, durasi"* | `GET /api/kolam`, `GET /api/kolam/:id` — kolam.test.js: *"GET /api/kolam tanpa token tetap boleh (dipakai layar booking customer)"*; smoke: *"Daftar kolam publik"* | `PUT /api/kolam/:id` — kolam.test.js: *"admin mengubah tarif, lapak, durasi, dan jenis pemancingan"* + *"perubahan tersimpan di database (dibaca ulang lewat GET publik)"* | `DELETE /api/kolam/:id` — kolam.test.js: *"hapus kolam ditolak 409 bila masih ada booking aktif"* (409 lalu 200 setelah booking SELESAI); smoke: *"Hapus kolam ditolak 409 selama booking aktif"* | `GET /api/kolam?search=&status=` — kolam.test.js: *"cari kolam berdasarkan nama/jenis ikan dan filter status"*; smoke: *"Cari kolam (search)"* |
| **Booking** | `POST /api/bookings` — sesi.test.js: *"booking Sesi 1: jam dari admin, total = tarif PER SESI…"*; fase5b.test.js (KILOAN & validasi) | `GET /api/bookings`, `GET /api/bookings/:id` — fase5.test.js: *"Customer lihat booking sendiri"*, *"Admin lihat semua booking"* | `PATCH /api/bookings/:id/status` — fase5.test.js: *"PENDING -> DISETUJUI -> BERLANGSUNG -> SELESAI diterima"*, *"PENDING -> SELESAI (lompat) ditolak 400"*, *"mundur BERLANGSUNG -> DISETUJUI ditolak 400"* | `PATCH /api/bookings/:id/cancel` — roles.test.js: *"Booking cancel: beda per role"* (customer/admin/kasir) | `GET /api/bookings?search=&status=&tanggal=` — fase5b.test.js: *"admin mencari berdasarkan kode booking"*, *"…nama customer"*, *"…nama kolam"*, *"filter status dan tanggal berlaku"*, *"customer hanya mendapat booking miliknya walau mencari kode orang lain"* |
| **Kategori** | `POST /api/kategori` — menu.test.js: *"Create: admin menambah kategori (201)"*, *"…nama kosong ditolak 400, kode duplikat ditolak 400"* | `GET /api/kategori`, `GET /api/kategori/:id` — menu.test.js: *"Read: daftar & detail kategori (publik)"* | `PUT /api/kategori/:id` — menu.test.js: *"Update: admin mengubah nama kategori"* | `DELETE /api/kategori/:id` — menu.test.js: *"Delete: ditolak 409 selama masih dipakai produk, lalu berhasil setelah produk hilang"* | `GET /api/kategori?search=` — menu.test.js: *"Search: ?search= memfilter nama kategori"* |
| **Produk Kantin** | `POST /api/produk` (+ `POST /api/produk/:id/foto`) — menu.test.js: *"Create: admin menambah produk (201) dan kategori harus ada"*; upload.test.js: *"admin upload PNG -> 201, path /uploads/produk/... tercatat"* | `GET /api/produk`, `GET /api/produk/:id` — menu.test.js: *"Read: daftar & detail produk (publik)"* | `PUT /api/produk/:id` — menu.test.js: *"Update: admin mengubah harga, stok, dan status"* | `DELETE /api/produk/:id` — menu.test.js: *"Delete: produk tanpa riwayat pesanan benar-benar dihapus"*, *"Delete: produk yang pernah dipesan dinonaktifkan, riwayat detail tetap ada"* | `GET /api/produk?search=&kategoriId=&aktif=` — menu.test.js: *"Search & filter: ?search=, ?kategoriId=, ?aktif="* |
| **Akun Staf** | `POST /api/users` — users.test.js: *"admin buat akun KASIR -> 201, kode KSR..., password ter-hash"* | `GET /api/users`, `GET /api/users/:id` — users.test.js: *"admin GET -> hanya ADMIN/KASIR, customer tidak ikut"*, *"kasir GET /api/users -> 403"* | `PUT /api/users/:id` — users.test.js: *"ubah akun: nama & email -> 200"*, *"admin tidak boleh mengubah role akun sendiri -> 400"* | `PATCH /api/users/:id/nonaktifkan` (+ `/aktifkan`) — users.test.js: *"nonaktifkan akun -> is_active false, login ditolak 403"*, *"aktifkan lagi -> is_active true, login berhasil"*, *"admin tidak boleh menonaktifkan akun sendiri -> 400"* | `GET /api/users?search=` — users.test.js: *"cari nama -> ketemu"*, *"filter role=KASIR -> hanya kasir"* |

Catatan matriks: seluruh sel terisi dan teruji. Tiga sel sebelumnya tidak ada dan **diimplementasikan pada Fase 5**: pencarian kolam (KOL-5), pencarian/filter kategori & produk (MENU-1/3/6), serta aturan hapus kolam 409 (KOL-4) dan hapus produk → nonaktif (MENU-5).

### Kebutuhan fungsional vs implementasi (status jujur)

| REQ | Isi ringkas | Status | Bukti / alasan |
|---|---|---|---|
| AUTH-1 | Register + **nomor HP** | DIUBAH SESUAI KEPUTUSAN | Keputusan pemilik: kolom `nomor_hp` tidak ditambahkan (Fase 4). Register memakai nama/email/password, role CUSTOMER |
| AUTH-2..5, 7, 8 | Validasi, bcrypt, login/refresh, logout mencabut token, DataStore | SESUAI | auth.test.js, fase5.test.js (logout), smoke |
| AUTH-6, AUTH-9, RBAC-6, SAF-2, C-02 | Auto-refresh, navigasi per role, menu per role, konfirmasi dialog, Compose | TIDAK BISA DIVERIFIKASI | Kode ada (lihat §Refresh token Android); Android belum dibuild |
| RBAC-1..5 | Auth & role di semua endpoint, identitas dari token | SESUAI | fase5.test.js (keranjang), smoke 102 pemeriksaan |
| PROF-1, 3, 4 | Profil sendiri, admin lihat customer, tanpa password | SESUAI | profile.test.js, customers.test.js |
| PROF-2 | Ubah nama + **nomor HP + foto profil** | DIUBAH SESUAI KEPUTUSAN | Hanya `name` yang bisa diubah (keputusan pemilik) |
| KOL-1 | Create kolam + **deskripsi & foto kolam** | DIUBAH SESUAI KEPUTUSAN | Kolam tanpa kolom deskripsi/foto; CRUDS inti berjalan |
| KOL-2..6 | Read, Update, Delete 409, Search, validasi | SESUAI | kolam.test.js (termasuk tes baru hapus 409 + search) |
| BKG-1, 3, 4, 5, 6 | Create, bentrok, kapasitas/tanggal, kode unik, read per peran | SESUAI | sesi.test.js, fase5b.test.js |
| BKG-2 | Total = harga × durasi | DIUBAH SESUAI KEPUTUSAN | Data usaha final: tarif **per sesi**; `total_harga = kolam.harga` (snapshot) |
| BKG-7 | Ubah jadwal booking selama PENDING | DIUBAH SESUAI KEPUTUSAN | Tidak disediakan; hanya ubah status (admin) dan batal |
| BKG-8, 9, 10 | Alur status, pembatalan, pencarian | SESUAI | fase5.test.js (transisi), roles.test.js (cancel), fase5b.test.js (search/filter) |
| MENU-1..7 | Kategori & produk CRUDS termasuk search, aturan hapus | SESUAI | menu.test.js (16 tes), upload.test.js (foto) |
| MENU-2 | Produk + **deskripsi** | DIUBAH SESUAI KEPUTUSAN | Kolom deskripsi tidak ada; foto produk tersedia |
| ORD-1..8, 10 | Keranjang, pesanan tertaut booking, total server, stok atomik, alur status, kasir/admin lihat | SESUAI | roles.test.js, fase5.test.js, fase5b.test.js (nomor_lapak) |
| ORD-9 | Customer batal pesanan PENDING | DIUBAH SESUAI KEPUTUSAN | Batal pesanan = KASIR saja (keputusan Fase 1/2); customer 403 |
| TRX-1..4 | Transaksi, total server, bukti bayar, verifikasi LUNAS | SESUAI | transaksi.test.js, upload.test.js, fase5.test.js, fase5b.test.js (berat) |
| TRX-5 | Customer lihat transaksi miliknya | DIUBAH SESUAI KEPUTUSAN | `/api/transaksi` ADMIN-only (SRS 4.3); riwayat customer lewat booking/pesanan |
| HSL-1..6 | CRUDS hasil pemancingan | DIUBAH SESUAI KEPUTUSAN | Fitur dihapus sesuai arahan hak akses final; arsip `hasil_pancing_backup` |
| RPT-1, 2 | Dashboard & laporan pendapatan | SESUAI | laporan.test.js, smoke |
| FILE-1..5, 7 | Penyimpanan lokal, tipe/ukuran, nama unik, URL, gitignore | SESUAI | upload.test.js + smoke (PNG 200 image/png) |
| FILE-4 | Pilih dari galeri **atau kamera** | DIUBAH SESUAI KEPUTUSAN | Photo Picker (galeri) tanpa izin tambahan; kamera tidak dipakai |
| FILE-6 | Salinan internal sebelum unggah | BELUM SESUAI | Upload langsung dari URI (belum dikerjakan) |
| PERF-1, 3, 4 | Respons cepat, Coroutines, ≤2 MB | SESUAI | smoke lokal < 100 ms |
| PERF-2 | Limit jumlah data | BELUM SESUAI | Belum ada parameter `limit` |
| SEC-1..4 | bcrypt, `.env`, auth+role, validasi | SESUAI | seluruh suite + smoke |
| SAF-1, 3 | Atomik & riwayat aman | SESUAI | pesanan/transaksi dalam transaksi DB; produk pernah dipesan dinonaktifkan |
| SEC-5 | 500 tidak membocorkan detail | SESUAI | 44 respons 500 diganti pesan generik + `console.error`; fase5b.test.js: *"error database -> 500 dengan pesan generik, bukan err.message"* |

### Butir review yang dikerjakan pada Fase 5 lanjutan

1. **Transaksi KILOAN berbasis berat** — migration `20261229_fase5_berat_lapak.sql`: kolom `transaksi.berat_kg NUMERIC(10,2)`, `CHECK chk_transaksi_berat_positif (berat_kg > 0)`, `CHECK chk_transaksi_berat_hanya_booking (pesanan_id IS NULL)`, dan **trigger** `trg_transaksi_berat` yang menegakkan *wajib > 0 untuk booking KILOAN* dan *wajib NULL untuk booking SESI/pesanan* (CHECK tidak bisa membaca tabel lain). Server menghitung `total_bayar = berat_kg × kolam.harga`; total kiriman klien ditolak; hanya ADMIN. Tes: 11 tes di fase5b.test.js (+ smoke 5 pemeriksaan) + Postman request dengan skrip asersi total.
2. **Pencarian booking (BKG-10)** — `GET /api/bookings?search=&status=&tanggal=`; admin mencari kode/nama customer/nama kolam, customer tetap terkunci pada `userId`. Tes: 6 tes fase5b.test.js (termasuk isolasi data customer) + smoke 5 pemeriksaan + Postman 5 request.
3. **Matriks CRUDS** — §Matriks di atas; tiga sel yang belum ada diimplementasikan (pencarian kolam, pencarian/filter kategori & produk, aturan hapus kolam/produk).
4. **SEC-5** — lihat tabel di atas (44 titik + handler global).
5. **Refresh token Android** — lihat §Refresh token Android di bawah.
6. **Audit jujur** — status DIUBAH SESUAI KEPUTUSAN dipakai untuk BKG-2, BKG-7, ORD-9, HSL-*, nomor HP/foto profil, deskripsi kolam/produk, TRX-5, FILE-4.
7. **nomor_lapak** — migration yang sama: `pesanan.nomor_lapak INTEGER NOT NULL` + `CHECK (> 0)`; server menurunkan `kolamId` dari booking (kiriman klien yang berbeda ditolak 400), memvalidasi `1..kapasitas`, dan menolak item keranjang milik orang lain. Tes: 5 tes fase5b.test.js + smoke 3 pemeriksaan.

### Refresh token di Android (syarat dosen)

| Syarat | File & fungsi |
|---|---|
| (a) Token dipulihkan dari DataStore saat aplikasi dibuka | `presentation/auth/SplashViewModel.kt` → `init` memanggil `AuthRepository.pulihkanSesi()`; di dalamnya `data/local/TokenStore.kt` → `muatKeMemori()` membaca access/refresh token, lalu `GET /api/profile` mengisi `Session.currentUser` |
| (b) 401 ditangani OkHttp `Authenticator` (tukar refresh lalu ulang sekali) | `data/remote/ApiClient.kt` → `authenticator` (batas `jumlahPercobaan(response) >= 2`), `tukarRefreshToken()` memakai client terpisah agar tidak rekursif, lalu request diulang dengan token baru |
| (c) Refresh gagal → sesi dihapus & ke Login | `ApiClient.authenticator` memanggil `TokenStore.clearTokensAsync()` + `AuthEvents.kirimSesiBerakhir()`; `navigation/AppNavGraph.kt` mengumpulkan `AuthEvents.sesiBerakhir` lalu `navigate(Screen.Login.route)` dengan `popUpTo(startDestination)` |

Cara uji manual (diperlukan build + emulator):
1. `.env` backend: set `JWT_EXPIRES_IN=1m` (nama variabel di proyek ini; instruksi menyebut `JWT_ACCESS_EXPIRES_IN`), restart backend.
2. Login di emulator, biarkan aplikasi terbuka > 1 menit, lalu lakukan aksi yang memanggil API (buka Booking / Dashboard).
3. Harapan: request pertama 401 → Authenticator menukar refresh token → request diulang dan berhasil; pengguna **tidak** diminta login ulang. Cek log OkHttp: ada `401` diikuti request kedua `200`.
4. Uji negatif: hapus baris refresh token di DB (`DELETE FROM refresh_tokens WHERE user_id=<id>`), lalu aksi lagi → aplikasi harus kembali ke layar Login tanpa crash.
5. Kembalikan `JWT_EXPIRES_IN` ke nilai normal setelah uji.

### Masih terbuka

0. **Tema warna aplikasi** — SRS 4.1 menyebut tema biru laut/oranye senja/hijau rumput; atas permintaan
   pemilik, palet diganti mengikuti referensi desain dashboard (netral terang + aksen teal `#0D9488`).
   Status: **DIUBAH SESUAI KEPUTUSAN**; mode terang & gelap tetap tersedia. Menu "Canteen" kini "Kantin".
1. `FILE-6` (salinan lokal sebelum unggah) dan `PERF-2` (`limit` daftar) belum dikerjakan.
2. Android **BELUM DIBUILD** — seluruh UI (termasuk input berat transaksi, pencarian booking, nomor lapak) baru diverifikasi statis.
3. `berat_kg` pada transaksi lama: tidak ada data lama (tabel dev kosong saat migration), sehingga tidak perlu backfill berat.

## Status Final

- Backend: Fase 1–5 selesai — `npm test` **17 suite / 271 tes lulus**, smoke HTTP **103/103 PASS**, Postman **73 request**, matriks CRUDS 5 fitur terisi penuh.
- Android: kode lengkap untuk seluruh fase, **BELUM DIBUILD**; checklist uji manual di `KK-Fishing-Android/README.md`.
- Commit masih lokal (pemilik yang push).


## RBAC versi 3 — KASIR menerima pembayaran (perubahan keputusan pemilik)

Perubahan ini menggantikan aturan "transaksi hanya ADMIN". Audit memakai matriks di bawah dan **tidak** menandainya sebagai pelanggaran.

| Aksi | KASIR | ADMIN | CUSTOMER | Bukti tes |
|---|---|---|---|---|
| Ubah status booking (Setujui/Mulai/Selesai/Batal) | 200 | 403 | 403 | `rbac_v3.test.js` (matriks role), `roles.test.js` |
| Semua endpoint transaksi (`GET/POST/PATCH`, bukti) | 200 | 403 | 403 | `rbac_v3.test.js`, `transaksi.test.js`, `upload.test.js` |
| Proses/batalkan pesanan | 200 | 403 | 403 | `rbac_v3.test.js`, `roles.test.js` |
| Laporan ringkasan & pendapatan | 403 | 200 | 403 | `laporan.test.js`, `rbac_v3.test.js` |
| Baca daftar booking/pesanan | 200 (semua) | 200 (semua, baca saja) | 200 (hanya miliknya) | `rbac_v3.test.js` |
| CRUDS master (kolam, sesi, kategori, produk, akun staf) | 403 | 200 | 403 | `roles.test.js`, `kolam.test.js`, `menu.test.js` |

Pemicu transaksi otomatis (dieksekusi KASIR, atomik, tanpa ganda):

| Kejadian | Transaksi | Total | Tes |
|---|---|---|---|
| booking SESI `DISETUJUI -> BERLANGSUNG` | dibuat saat Mulai (dibayar di muka) | `booking.total_harga` (snapshot) | `rbac_v3.test.js` "Mulai dengan TUNAI" |
| booking KILOAN `BERLANGSUNG -> SELESAI` | dibuat saat Selesai, wajib `beratKg > 0` | `berat_kg x kolam.harga` | `rbac_v3.test.js` "berat 2,5 kg" |
| pesanan -> `SELESAI` | dibuat saat Selesai | `pesanan.total_harga` | `rbac_v3.test.js` "KASIR menyelesaikan pesanan" |

Catatan teknis:
- Kolom `transaksi.admin_id` di-*rename* menjadi `transaksi.dicatat_oleh` (migration `20261229_fase5b_rbac_v3.sql`, RENAME COLUMN — bukan kolom baru); isinya id KASIR yang mencatat/melunasi.
- `metode_bayar` boleh NULL ("bayar nanti") dengan CHECK `chk_transaksi_metode`; CHECK `chk_transaksi_lunas_metode` mewajibkan metode saat LUNAS.
- `GET /api/laporan/pendapatan` menambah `deretHarian` (semua hari pada rentang, hari kosong = 0, zona Asia/Jakarta, hanya LUNAS), default 7 hari terakhir, maksimal 90 hari.
