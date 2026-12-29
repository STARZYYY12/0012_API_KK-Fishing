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

## Fase 5 (Hari 29) — uji menyeluruh, koleksi Postman, audit akhir

Status yang dipakai: **SESUAI** (ada bukti eksekusi), **BELUM SESUAI** (tidak ada / menyimpang, dengan alasan), **TIDAK BISA DIVERIFIKASI** (kode ada, tidak dapat dijalankan di environment agen — Android belum dibuild).

### Bukti pengujian (keluaran asli)

`npm test` (Jest + supertest, DB `kk_fishing_test`):

```
Test Suites: 15 passed, 15 total
Tests:       229 passed, 229 total
Time:        55.364 s
```

Sebelum Fase 5: 211 tes / 14 suite. Tambahan `__tests__/fase5.test.js` = 18 tes.

`node scripts/smoke-fase5.js` (server hidup, DB tes, 90 pemeriksaan HTTP nyata):

```
===== RINGKASAN SMOKE TEST =====
Total pemeriksaan: 90
PASS: 90
FAIL: 0
```

Koleksi Postman: `docs/postman/KK-Fishing.postman_collection.json` (13 folder, 68 request) + `KK-Fishing.postman_environment.json` (kredensial dikosongkan, diisi dari `.env`).

### Constraint dosen (C-01 … C-11)

| No | Constraint | Status | Bukti |
|---|---|---|---|
| C-01 | Individu, project unik | SESUAI | Repo pribadi STARZYYY12/KK-Fishing-* |
| C-02 | Compose, tanpa XML layout | TIDAK BISA DIVERIFIKASI (BELUM DIBUILD) | Semua layar Compose; tidak ada `res/layout` |
| C-03 | MVVM + Navigation Compose, UI tidak memanggil Retrofit | SESUAI (statis) | Retrofit hanya di `core/ServiceLocator.kt`; layar memanggil ViewModel |
| C-04 | JWT access+refresh, RBAC di backend | SESUAI | `middleware/auth.js` + `middleware/role.js`; 401/403 terbukti |
| C-05 | Minimal 4 entitas berelasi | SESUAI | 12 tabel (termasuk `sesi_kolam`) |
| C-06 | Minimal 5 CRUDS | SESUAI | Kolam, Booking, Kategori, Produk Kantin, Akun Staf |
| C-07 | REST API JSON | SESUAI | Envelope `{success, message, data}` |
| C-08 | PostgreSQL, bukan Room | SESUAI | Sequelize; token di DataStore |
| C-09 | Local file storage | SESUAI | `uploads/produk`, `uploads/transaksi` → HTTP 200 `image/png` |
| C-10 | ≥30 commit + README progres | SESUAI | Backend 65 commit, Android 61 commit (belum di-push) |
| C-11 | Rahasia di `.env` | SESUAI | `.env` di `.gitignore`; seed & Postman memakai variabel |

### REQ per fitur vs implementasi

| REQ | Isi ringkas | Status | Bukti / catatan |
|---|---|---|---|
| AUTH-1 | Register + nomor HP | BELUM SESUAI | Register nama/email/password; kolom `nomor_hp` dilarang instruksi Fase 4 |
| AUTH-2 | Validasi register (409 duplikat, format, password ≥8) | SESUAI | tes auth + smoke |
| AUTH-3 | bcrypt, tanpa plaintext | SESUAI | respons tanpa `password_hash` |
| AUTH-4 | Login → access+refresh+user, 401 aman | SESUAI | smoke 3 role + 401 |
| AUTH-5 | Refresh valid/tercabut | SESUAI | rotasi token + tes |
| AUTH-6 | Auto-refresh Android, ulang 1x | TIDAK BISA DIVERIFIKASI | `core/ApiClient` (Authenticator) ada di kode |
| AUTH-7 | Logout mencabut refresh token | SESUAI | baru Fase 5: `POST /api/auth/logout` + `AuthRepository.logout()`; 3 tes |
| AUTH-8 | Token di DataStore | SESUAI | `data/local/TokenStore.kt` |
| AUTH-9 | Beranda per role | TIDAK BISA DIVERIFIKASI | `AppNavGraph` + `HomeScreen` |
| RBAC-1 | Auth di endpoint non-publik | SESUAI | diperbaiki: `/api/keranjang` sebelumnya terbuka |
| RBAC-2 | Role menolak 403 | SESUAI | matriks 401/403 di smoke |
| RBAC-3 | Matriks role sesuai SRS 4.3 | SESUAI | 90 pemeriksaan smoke |
| RBAC-4 | Identitas dari token | SESUAI | diperbaiki: keranjang `req.user.id`, `userId` body diabaikan |
| RBAC-5 | Role tak bisa diubah via register/profil | SESUAI | `PUT /api/profile` hanya `name` |
| RBAC-6 | Menu per role di UI | TIDAK BISA DIVERIFIKASI | `HomeScreen.kt` |
| PROF-1 | Profil sendiri | SESUAI | `GET /api/profile` |
| PROF-2 | Ubah nama + nomor HP + foto | BELUM SESUAI | hanya `name` (kolom tambahan dilarang) |
| PROF-3 | Admin lihat/cari customer | SESUAI | `GET /api/customers?cari=` |
| PROF-4 | Tanpa password di respons | SESUAI | tes + smoke |
| KOL-1 | Create kolam termasuk deskripsi & foto | SEBAGIAN | CRUDS lengkap; deskripsi & foto kolam belum ada |
| KOL-2 | Read semua role | SESUAI | `GET /api/kolam(-/:id)` |
| KOL-3 | Update seluruh data | SESUAI | whitelist `FIELD_KOLAM` |
| KOL-4 | Hapus ditolak bila ada booking aktif | SESUAI | 409 + tes |
| KOL-5 | Search + filter status | SESUAI | `?search=`, `?status=` |
| KOL-6 | Validasi kolam | SESUAI | kapasitas negatif 400, harga negatif 400, KILOAN tanpa jam 400 |
| BKG-1 | Create booking | SESUAI (bentuk berubah) | SESI: `sesiId`; KILOAN: tanggal (+ jam opsional); jam dari server |
| BKG-2 | Total = harga × durasi | BELUM SESUAI (sengaja) | instruksi data usaha final: tarif per sesi, snapshot `kolam.harga` |
| BKG-3 | Tolak bentrok | SESUAI | bentrok sesi + booking ganda ditolak |
| BKG-4 | Tolak melebihi kapasitas & tanggal lewat | SESUAI | kuota penuh 400, tanggal lampau 400 (WIB) |
| BKG-5 | Kode unik, status awal PENDING | SESUAI | `kode` + default status |
| BKG-6 | Read per peran | SESUAI | customer miliknya, admin semua |
| BKG-7 | Ubah jadwal saat PENDING | BELUM SESUAI | belum ada endpoint; hanya ubah status & batal |
| BKG-8/9 | Alur status + pembatalan | SESUAI | diperbaiki Fase 5: lompatan/mundur 400 (6 tes) |
| BKG-10 | Search booking multi-field | SEBAGIAN | filter dasar ada; teks bebas belum |
| MENU-1 | Kategori CRUDS + tolak hapus terpakai | SESUAI | tes kategori |
| MENU-2 | Produk create + foto | SEBAGIAN | foto via `POST /api/produk/:id/foto`; deskripsi tidak ada |
| MENU-3..6 | Read/filter/update/search/delete→nonaktif | SESUAI | tes produk |
| MENU-7 | Produk nonaktif tidak bisa dipesan | SESUAI | keranjang menolak `isAktif=false` |
| ORD-1 | Keranjang CRU | SESUAI | diperbaiki: auth + milik sendiri + cek stok (7 tes) |
| ORD-2..8 | Pesanan tertaut booking, total server, stok atomik, alur status | SESUAI | `pesananController` + tes roles |
| ORD-9 | Customer batal pesanan PENDING | BELUM SESUAI | keputusan Fase 1/2: batal = KASIR saja |
| ORD-10 | Admin lihat semua pesanan | SESUAI | smoke |
| TRX-1/2 | Transaksi + total dihitung server | SESUAI | XOR parent + nominal klien ditolak |
| TRX-3 | Bukti JPEG/PNG ≤2 MB | SESUAI | `text/plain` 400 di smoke; PNG 201 |
| TRX-4 | Verifikasi LUNAS | SESUAI | status mundur 400 |
| TRX-5 | Customer lihat transaksi sendiri | SEBAGIAN | `/api/transaksi` ADMIN-only (SRS 4.3); riwayat customer lewat booking/pesanan |
| HSL-1..6 | CRUDS hasil pemancingan | BELUM SESUAI (sengaja) | dihapus sesuai arahan hak akses final; arsip `hasil_pancing_backup` |
| RPT-1 | Dashboard admin | SESUAI | `GET /api/dashboard` |
| RPT-2 | Laporan pendapatan rentang tanggal | SESUAI | `/api/laporan/ringkasan`, `/pendapatan` |
| FILE-1..5,7 | Penyimpanan lokal, tipe/ukuran, nama unik, tampil URL, gitignore | SESUAI | smoke + tes upload |
| FILE-4 | Pilih dari galeri atau kamera | SEBAGIAN | Photo Picker (galeri) tanpa izin tambahan |
| FILE-6 | Salinan internal sebelum unggah | BELUM SESUAI | upload langsung dari URI |
| PERF-1/3/4 | Respons cepat, Coroutines, ≤2 MB | SESUAI | smoke lokal < 100 ms |
| PERF-2 | Limit jumlah data pada daftar | BELUM SESUAI | belum ada parameter `limit` |
| SAF-1/3 | Atomik & riwayat aman | SESUAI | transaksi DB + tanpa endpoint hapus transaksi |
| SAF-2 | Konfirmasi aksi destruktif | TIDAK BISA DIVERIFIKASI | dialog ada di kode, belum dijalankan |
| SEC-1..4 | bcrypt, `.env`, auth+role, validasi | SESUAI | termasuk perbaikan keranjang |
| SEC-5 | Pesan error tidak bocor | SEBAGIAN | sebagian 500 masih `err.message` (warisan fase awal) |

### Cacat yang ditemukan & diperbaiki di Fase 5

| # | Cacat | Perbaikan | Bukti |
|---|---|---|---|
| 1 | `POST /api/auth/logout` tidak ada → refresh token tetap sah | endpoint baru + Android memanggilnya | 3 tes fase5 |
| 2 | Ubah status booking menerima status apa pun | tabel transisi + validasi | 6 tes |
| 3 | `/api/keranjang` tanpa auth & `userId` dari body | auth CUSTOMER + identitas token + cek milik & stok | 7 tes + smoke |
| 4 | Guard `router.use` di `/api` membalas 403 untuk path tak dikenal | guard per-route → 404 | 1 tes + smoke |

### Masih terbuka (butuh keputusan pemilik)

1. `nomor_hp`/foto profil (AUTH-1, PROF-2) dan deskripsi/foto kolam (KOL-1) — dilarang instruksi sebelumnya.
2. `total = harga × durasi` (BKG-2) diganti tarif per sesi sesuai data usaha final.
3. Endpoint ubah jadwal booking (BKG-7) & pencarian teks booking (BKG-10) belum ada.
4. Customer batal pesanan (ORD-9) tidak diizinkan — hanya KASIR.
5. Transaksi KILOAN masih Rp 0: `berat_kg × harga` belum bisa dihitung (kolom berat tidak ada).
6. PERF-2 (limit daftar) & FILE-6 (salinan lokal) belum dikerjakan.

## Status Final

- Backend: Fase 1–4 selesai; **Fase 5 (uji menyeluruh) selesai** — `npm test` 15 suite / **229 tes lulus**, smoke test HTTP **90/90 PASS**, koleksi Postman 68 request, 4 cacat diperbaiki.
- Android: seluruh layar ada di kode, **BELUM DIBUILD** di environment agen (tidak ada JDK/Android SDK) → wajib build + uji manual di Android Studio memakai checklist di `KK-Fishing-Android/README.md`.
- Belum di-push: seluruh commit masih lokal (pemilik yang push).
