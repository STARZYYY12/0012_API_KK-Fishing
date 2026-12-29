# Audit Kepatuhan — Backend KK Fishing

Tanggal audit: 29 Desember 2026
Repo: `KK-Fishing-Backend` (branch `main`)
Commit saat audit: 89 (termasuk `fix(security)` + `chore(env)` + dokumen ini)
Runtime: Node 24, PostgreSQL, `NODE_ENV=test` untuk tes

Hasil tes nyata pada audit ini:

```
Test Suites: 18 passed, 18 total
Tests:       294 passed, 294 total
```

```
===== RINGKASAN SMOKE TEST =====
Total pemeriksaan: 109
PASS: 109
FAIL: 0
```

Smoke dijalankan terhadap server uji `PORT=3005 DB_NAME=kk_fishing_test` (bukan DB development).

## Ringkasan Status

| Area | Status | Catatan |
|---|---|---|
| A. Kode/praktik terlarang (backend) | 2 pelanggaran ditemukan & diperbaiki; 3 temuan menunggu keputusan | lihat bagian A |
| B. Syarat dosen (backend) | Sebagian SESUAI, 1 TIDAK SESUAI | relasi FK minim (lihat B-4) |
| C. Keputusan terkunci | Menyimpang pada hak akses transaksi/status booking | RBAC versi 3 menggantikan bagian role (lihat C) |
| D. Tes | SESUAI | 294 tes + 109 smoke lulus |
| E. Dokumen | file ini |  |

---

## A. Kode dan Praktik Terlarang (butir 9–16)

Perintah dijalankan dari root `KK-Fishing-Backend`.

### A-9. Rahasia hardcode (JWT secret, password DB, password akun uji, API key)

```
grep -rn "JWT_SECRET\|DB_PASSWORD\|ADMIN_PASSWORD\|KASIR_PASSWORD\|password.*=.*['\"][A-Za-z0-9!@#]" \
  --include="*.js" --include="*.json" . --exclude-dir=node_modules --exclude-dir=.git | grep -v "process.env"
```

Hasil: **0 rahasia produksi**. Yang muncul hanya:
- `middleware/auth.js:12` dan `controllers/authController.js:14` → memakai `JWT_SECRET` dari `process.env` (bukan nilai literal).
- `scripts/seed-dev.js:16,73` dan `scripts/smoke-fase5.js:7` → komentar/teks petunjuk bahwa kredensial wajib dari `.env`.
- `__tests__/jam_operasional.test.js:271,273` → **fixture tes** `seedadmin123` / `seedkasir123` (akun DB tes sekali pakai, bukan kredensial aplikasi nyata).
- `docs/postman/KK-Fishing.postman_environment.json` → `adminPassword` dan `kasirPassword` bernilai **kosong** (diisi manual).

Status: **SESUAI**.

### A-10. File yang tidak boleh ter-track + riwayat

```
git ls-files | grep -E "^\.env$|node_modules/|^uploads/|^backups/|\.csv$|\.sql\.bak$|\.env\.local"
git log --all --oneline --name-only --diff-filter=A -- .env '.env*'
git log --all -p -S "ADMIN_PASSWORD=" --oneline
```

Hasil: `git ls-files` → **0 file terlarang**. `.gitignore` memuat `node_modules/`, `.env`, `uploads/`, `backups/`, `npm-debug.log*`.
Riwayat: hanya `.env.example` yang pernah ditambahkan (commit `9914ae8`, `eb2fb4b`); `.env` asli **tidak pernah** masuk riwayat. `git grep` di semua revisi hanya menemukan `.env.example` dengan nilai placeholder.
**Temuan & perbaikan:** `.env.example` sebelumnya memuat nilai placeholder (`DB_PASSWORD=postgres`, `JWT_SECRET=dev-secret-ubah-later`, `CORS_ORIGIN=*`). Kini hanya nama kunci (nilai kosong) — commit `909893b`.

Status: **SESUAI** (setelah perbaikan).

### A-11. SQL string concatenation dengan input pengguna

```
grep -rn "sequelize.query(" --include="*.js" controllers utils scripts | grep "\${"
```

Hasil: **0 temuan**. Semua query memakai `:named` replacements (`utils/laporan` memakai `:dari`, `:sampai`; `pesananController` memakai `:id`), sisanya ORM Sequelize.

Status: **SESUAI**.

### A-12. `sync({force:true})` / `sync({alter:true})` di jalur server normal

```
grep -rn "sync({ *force\|sync({ *alter" --include="*.js" . --exclude-dir=node_modules
```

Hasil:
- `server.js:9` → `.sync({ alter: false })` (tidak mengubah skema).
- Semua `sync({ force: true })` hanya di `__tests__/*.test.js`, dan setiap suite memanggil `pastikanDbTest(sequelize)` (`__tests__/helpers/guards.js`) yang menolak jalan bila `DB_NAME` tidak berakhiran `_test`.
- **Temuan & perbaikan:** `utils/waktu.js` menerapkan `WAKTU_UJI` tanpa syarat; kini hanya saat `NODE_ENV === 'test'` — commit `27997cf`.

Status: **SESUAI** (setelah perbaikan).

### A-13. Respons memuat password / hash / refresh token orang lain; 500 membocorkan detail

```
grep -rn "password_hash\|refresh_token\|refreshToken" --include="*.js" controllers routes middleware
grep -rn "status(500)" -A3 --include="*.js" controllers middleware | grep "err\."
```

Hasil:
- `userController` memilih `ATTR = ['id','kode','name','email','role','is_active']` (tanpa `password_hash`).
- `authController` mengembalikan `user` dengan field terpilih + token milik pemohon sendiri.
- Semua `500` memakai pesan generik `'Terjadi kesalahan pada server'`; detail hanya ke `console.error` di server (SEC-5; commit `9a3006b` memperbaiki catch yang sebelumnya membuat respons menggantung).

Status: **SESUAI**.

### A-14. Endpoint tanpa authenticate / authorize yang benar

Tabel lengkap route ada di bagian "Tabel Route" (60 route). Ringkas:
- Publik dengan alasan: `/api/auth/*` (register/login/refresh), katalog `GET /api/kolam`, `GET /api/kolam/:id`, `GET /api/kolam/:kolamId/sesi`, `GET /api/kolam/:id/ketersediaan`, `GET /api/kategori`, `GET /api/produk`.
- Semua route lain memakai `authenticate`; `authorize` dipasang per route atau `router.use` (customers, keranjang, users).
- **Temuan (menunggu keputusan):** `POST /api/bookings` dan `POST /api/pesanan/from-cart` hanya `authenticate`; pembatasan peran ada di controller/aturan kepemilikan, bukan `authorize`. Mengubahnya menjadi `authorize('CUSTOMER')` mengubah hak akses → menunggu persetujuan pemilik.

Status: **SEBAGIAN** — lihat temuan di atas.

### A-15. Endpoint debug / route sementara / userId dari body / CORS longgar / dependency tanpa alasan

```
grep -rn "req.body.userId\|req.body.user_id" --include="*.js" controllers
grep -n "cors(" -A4 app.js
node -e "console.log(Object.keys(require('./package.json').dependencies))"
```

Hasil:
- `userId` dari body: **0 temuan** (identitas selalu dari `req.user` hasil verifikasi JWT).
- **Temuan (menunggu keputusan):** `routes/admin.js` berisi dua route demo: `GET /api/admin/profile` (duplikat `/api/profile`) dan `GET /api/admin/admin-only` (pesan "Hanya ADMIN yang bisa akses"). Tidak dipakai aplikasi/tes.
- **Temuan (menunggu keputusan):** `app.js:22` `app.use(cors())` = wildcard `*`; `CORS_ORIGIN` ada di `.env.example` tetapi tidak dipakai kode.
- Dependency: `bcrypt, cors, dotenv, express, express-validator, jsonwebtoken, multer, pg, sequelize` — semuanya dipakai; devDeps `jest, nodemon, supertest` dipakai. Tidak ada dependency tanpa alasan.

Status: **SEBAGIAN** — 2 temuan menunggu keputusan.

### A-16. Sisa fitur hasil pancing

```
git ls-files | grep -i pancing
grep -rn "hasil_pancing\|hasilPancing" --include="*.js" . --exclude-dir=node_modules
```

Hasil: hanya `migrations/20261219_drop_hasil_pancing.sql` (migration penghapusan, bagian dari keputusan pemilik). Tidak ada route/controller/model/tes yang tersisa.

Status: **SESUAI**.

---

## B. Syarat Dosen (bagian backend)

| Syarat | Status | Bukti |
|---|---|---|
| REST API + JSON | SESUAI | Seluruh respons `{success, message/data}`; 60 route di tabel bawah |
| PostgreSQL | SESUAI | `config/database.js` + `sequelize` (dialect postgres), 12 tabel di `docs/schema-database.md` |
| JWT access + refresh | SESUAI | `utils/token.js`, `controllers/authController.js` (`generateAccessToken`, `generateRefreshToken`, `saveRefreshToken`, rotasi di `refresh`) |
| Role-based authorization | SESUAI | `middleware/auth.js`, `middleware/role.js`, `__tests__/roles.test.js`, `__tests__/rbac_v3.test.js` |
| 4+ entitas berelasi (FK nyata) | **TIDAK SESUAI (temuan)** | Dev DB hanya 4 constraint FK: `bookings.sesi_id→sesi_kolam`, `transaksi.booking_id→bookings`, `transaksi.dicatat_oleh→users` (dobel). Relasi inti `bookings.user_id`, `bookings.kolam_id`, `pesanan.booking_id`, `detail_pesanan.*`, `keranjang_belanja.*`, `produk_kantin.kategori_id` **tidak** punya FK; model Sequelize juga tidak mendeklarasikan `belongsTo/hasMany` (`grep` → 0). DB tes hasil `sync` punya 0 FK. Menambah FK = perubahan skema → butuh persetujuan. |
| 5 fitur CRUDS | SESUAI | matriks di bawah |
| Upload file lokal + validasi | SESUAI | `middleware/upload.js` (multer, JPEG/PNG maks 2 MB), folder `uploads/` di `.gitignore`, `__tests__/upload.test.js` |
| Total dihitung server | SESUAI | `utils/bookingTotal.js`, `utils/transaksiOtomatis.js`; klien tidak mengirim total |
| Stok atomik | SESUAI | `pesananController` memakai transaksi DB + `SELECT ... FOR UPDATE`; batal mengembalikan stok |
| README jujur | SESUAI | `README.md` mencatat status per hari + "BELUM DIBUILD" untuk Android |
| Jumlah commit | SESUAI | `git rev-list --count HEAD` = **89** (≥30), riwayat bertahap per hari/fase |

---

## Tabel Route (method, path, middleware, role)

| # | Method | Path | Middleware | Role diizinkan |
|---|---|---|---|---|
| 1 | GET | `/api/admin/profile` | authenticate | Semua login (aturan peran di controller) |
| 2 | GET | `/api/admin/admin-only` | authenticate + authorize(ADMIN) | ADMIN |
| 3 | POST | `/api/auth/register` | - | Publik |
| 4 | POST | `/api/auth/login` | - | Publik |
| 5 | POST | `/api/auth/refresh` | - | Publik |
| 6 | POST | `/api/auth/logout` | authenticate | Semua login (aturan peran di controller) |
| 7 | GET | `/api/bookings/` | authenticate | Semua login (aturan peran di controller) |
| 8 | GET | `/api/bookings/:id` | authenticate | Semua login (aturan peran di controller) |
| 9 | POST | `/api/bookings/` | authenticate | Semua login (aturan peran di controller) |
| 10 | PATCH | `/api/bookings/:id/status` | authenticate + authorize(KASIR) | KASIR |
| 11 | PATCH | `/api/bookings/:id/cancel` | authenticate + authorize(KASIR,CUSTOMER) | KASIR,CUSTOMER |
| 12 | GET | `/api/customers/` | authenticate + authorize(ADMIN) | ADMIN |
| 13 | GET | `/api/customers/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 14 | GET | `/api/kategori/` | - | Publik |
| 15 | GET | `/api/kategori/:id` | - | Publik |
| 16 | POST | `/api/kategori/` | authenticate + authorize(ADMIN) | ADMIN |
| 17 | PUT | `/api/kategori/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 18 | DELETE | `/api/kategori/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 19 | GET | `/api/keranjang/` | authenticate + authorize(CUSTOMER) | CUSTOMER |
| 20 | POST | `/api/keranjang/` | authenticate + authorize(CUSTOMER) | CUSTOMER |
| 21 | PATCH | `/api/keranjang/:id` | authenticate + authorize(CUSTOMER) | CUSTOMER |
| 22 | DELETE | `/api/keranjang/:id` | authenticate + authorize(CUSTOMER) | CUSTOMER |
| 23 | GET | `/api/kolam/` | - | Publik |
| 24 | GET | `/api/kolam/:id` | - | Publik |
| 25 | POST | `/api/kolam/` | authenticate + authorize(ADMIN) | ADMIN |
| 26 | PUT | `/api/kolam/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 27 | DELETE | `/api/kolam/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 28 | GET | `/api/kolam/:kolamId/sesi` | - | Publik |
| 29 | GET | `/api/kolam/:id/ketersediaan` | - | Publik |
| 30 | POST | `/api/kolam/:kolamId/sesi` | authenticate + authorize(ADMIN) | ADMIN |
| 31 | PUT | `/api/kolam/:kolamId/sesi/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 32 | DELETE | `/api/kolam/:kolamId/sesi/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 33 | GET | `/api/laporan/ringkasan` | - | Publik |
| 34 | GET | `/api/laporan/pendapatan` | - | Publik |
| 35 | GET | `/api/dashboard` | - | Publik |
| 36 | GET | `/api/pesanan/` | authenticate | Semua login (aturan peran di controller) |
| 37 | GET | `/api/pesanan/:id` | authenticate | Semua login (aturan peran di controller) |
| 38 | POST | `/api/pesanan/from-cart` | authenticate | Semua login (aturan peran di controller) |
| 39 | PATCH | `/api/pesanan/:id/cancel` | authenticate + authorize(KASIR) | KASIR |
| 40 | PATCH | `/api/pesanan/:id/status` | authenticate + authorize(KASIR) | KASIR |
| 41 | GET | `/api/produk/` | - | Publik |
| 42 | GET | `/api/produk/:id` | - | Publik |
| 43 | POST | `/api/produk/` | authenticate + authorize(ADMIN) | ADMIN |
| 44 | PUT | `/api/produk/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 45 | POST | `/api/produk/:id/foto` | authenticate + authorize(ADMIN) | ADMIN |
| 46 | DELETE | `/api/produk/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 47 | GET | `/api/profile/` | authenticate | Semua login (aturan peran di controller) |
| 48 | PUT | `/api/profile/` | authenticate | Semua login (aturan peran di controller) |
| 49 | GET | `/api/transaksi/` | authenticate + authorize(KASIR) | KASIR |
| 50 | GET | `/api/transaksi/:id` | authenticate + authorize(KASIR) | KASIR |
| 51 | GET | `/api/transaksi/:id/bukti` | authenticate + authorize(KASIR) | KASIR |
| 52 | POST | `/api/transaksi/` | authenticate + authorize(KASIR) | KASIR |
| 53 | PATCH | `/api/transaksi/:id/status` | authenticate + authorize(KASIR) | KASIR |
| 54 | POST | `/api/transaksi/:id/bukti` | authenticate + authorize(KASIR) | KASIR |
| 55 | GET | `/api/users/` | authenticate + authorize(ADMIN) | ADMIN |
| 56 | GET | `/api/users/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 57 | POST | `/api/users/` | authenticate + authorize(ADMIN) | ADMIN |
| 58 | PUT | `/api/users/:id` | authenticate + authorize(ADMIN) | ADMIN |
| 59 | PATCH | `/api/users/:id/nonaktifkan` | authenticate + authorize(ADMIN) | ADMIN |
| 60 | PATCH | `/api/users/:id/aktifkan` | authenticate + authorize(ADMIN) | ADMIN |


Catatan: `Semua login (aturan peran di controller)` berarti route tidak memakai `authorize`, tetapi controller membatasi data/aksi berdasarkan `req.user` (contoh: `GET /api/bookings` customer hanya miliknya; `POST /api/bookings` membuat booking atas nama pemohon).

---

## Matriks CRUDS (dengan bukti tes)

| Fitur | Create | Read | Update | Delete | Search |
|---|---|---|---|---|---|
| **Kolam** | `POST /api/kolam` (ADMIN) — `kolam.test.js` "admin membuat kolam lengkap" | `GET /api/kolam`, `GET /api/kolam/:id` (publik) — `kolam.test.js` "GET /api/kolam tanpa token tetap boleh" | `PUT /api/kolam/:id` (ADMIN) — "admin mengubah tarif, lapak, durasi…" | `DELETE /api/kolam/:id` (ADMIN, 409 bila ada booking aktif) — `rbac_v3`/smoke "Hapus kolam ditolak 409" | `GET /api/kolam?search=&status=` — `kolam.test.js` "cari kolam berdasarkan nama/jenis ikan dan filter status" |
| **Booking** | `POST /api/bookings` (customer) — `sesi.test.js` "booking Sesi 1…", `jam_operasional.test.js` | `GET /api/bookings`, `/:id` — `fase5b.test.js` "customer hanya mendapat booking miliknya" | `PATCH /api/bookings/:id/status` (KASIR, state machine) — `fase5.test.js` alur status, `rbac_v3.test.js` matriks role | Tidak ada DELETE; pembatalan `PATCH /api/bookings/:id/cancel` (CASIR/CUSTOMER saat PENDING) — `roles.test.js` "Booking cancel" | `GET /api/bookings?search=&status=&tanggal=` — `fase5b.test.js` "admin mencari berdasarkan kode/nama customer/nama kolam" |
| **Kategori** | `POST /api/kategori` (ADMIN) — `menu.test.js` "Create: admin menambah kategori (201)" | `GET /api/kategori`, `/:id` (publik) — "Read: daftar & detail kategori (publik)" | `PUT /api/kategori/:id` (ADMIN) — "Update: admin mengubah nama kategori" | `DELETE /api/kategori/:id` (ADMIN, 409 bila dipakai produk) — "Delete: ditolak 409 selama masih dipakai produk" | `GET /api/kategori?search=` — "Search: ?search= memfilter nama kategori" |
| **Produk** | `POST /api/produk` (ADMIN) + `POST /api/produk/:id/foto` — `menu.test.js` "Create: admin menambah produk (201)", `upload.test.js` | `GET /api/produk`, `/:id` (publik) — "Read: daftar & detail produk (publik)" | `PUT /api/produk/:id` (ADMIN) — `menu.test.js` update produk | `DELETE /api/produk/:id` (ADMIN; nonaktif bila ada riwayat) — smoke "Admin hapus produk uji → dinonaktifkan" | `GET /api/produk?search=&kategoriId=&aktif=` — "Search & filter: ?search=, ?kategoriId=, ?aktif=" |
| **Akun staf** | `POST /api/users` (ADMIN) — `users.test.js` "admin buat akun KASIR -> 201" | `GET /api/users`, `/:id` (ADMIN) — `users.test.js` "admin GET" | `PUT /api/users/:id` (ADMIN) — `users.test.js` ubah akun | Nonaktif/aktifkan `PATCH /api/users/:id/nonaktifkan|aktifkan` (ADMIN) — `users.test.js`, smoke "Admin menonaktifkan staf baru" | `GET /api/users?search=&role=` — "cari nama -> ketemu", "filter role=KASIR" |

---

## C. Penyimpangan dari "Keputusan Terkunci"

> Catatan konflik aturan: pesan pemilik "PERUBAHAN HAK AKSES (VERSI 3)" menyatakan **menggantikan** bagian "Keputusan terkunci" pada audit kepatuhan mana pun: KASIR yang menerima pembayaran dan mengubah status booking/pesanan, ADMIN hanya dashboard + data master + baca saja, dan `transaksi.admin_id` diganti `dicatat_oleh`. Audit ini memakai aturan versi 3 tersebut. Teks bagian C pada instruksi audit masih memuat aturan lama (Admin yang mengubah status & mencatat transaksi); **mohon konfirmasi** mana yang berlaku. Kode saat ini = versi 3.

| Butir keputusan | Kondisi kode | Status |
|---|---|---|
| Admin mengubah status booking & mencatat transaksi | Kode: KASIR (ADMIN 403) — sesuai RBAC v3, menyimpang dari teks C | **MENYIMPANG (versi 3)** |
| Kasir mengubah status pesanan & batal sebelum DIPROSES | Sesuai (KASIR 200; admin/customer 403) | SESUAI |
| Customer batal booking hanya saat PENDING | Sesuai (`bookingController.cancel`) | SESUAI |
| Status booking & pesanan (enum) | Sesuai: PENDING/DISETUJUI/BERLANGSUNG/SELESAI/DIBATALKAN; pesanan + DITERIMA/SIAP_DIANTAR | SESUAI |
| Dua jenis kolam (SESI Rp100.000/sesi, KILOAN Rp35.000/kg 08–23) | Sesuai seed + `kolam.sistem`; total SESI = snapshot per sesi, KILOAN = berat × harga | SESUAI |
| Total dihitung server | Sesuai | SESUAI |
| Tidak ada hasil pancing | Sesuai (hanya migration drop) | SESUAI |
| Customer tanpa transaksi & laporan | Sesuai (403) | SESUAI |

---

## D. Tes (keluaran asli)

```
$ npm test
Test Suites: 18 passed, 18 total
Tests:       294 passed, 294 total
Time:        66.326 s

$ BASE_URL=http://localhost:3005/api node scripts/smoke-fase5.js
Total pemeriksaan: 109
PASS: 109
FAIL: 0
```

---

## E. Tahap 2 — Perbaikan yang dikerjakan

| # | Perbaikan | Commit |
|---|---|---|
| 1 | `WAKTU_UJI` hanya aktif saat `NODE_ENV=test` (sebelumnya bisa membekukan waktu di mode apa pun) | `27997cf` |
| 2 | `.env.example` hanya memuat nama kunci (nilai rahasia dikosongkan) | `909893b` |
| 3 | Dokumen audit ini | commit docs menyusul |

### Temuan yang BELUM diperbaiki (menunggu keputusan pemilik)

1. **FK/relasi minim** — menambah `FOREIGN KEY` untuk `bookings.user_id`, `bookings.kolam_id`, `pesanan.booking_id/kolam_id/user_id`, `detail_pesanan.pesanan_id/produk_kantin_id`, `keranjang_belanja.user_id/produk_kantin_id`, `produk_kantin.kategori_id`, `sesi_kolam.kolam_id`, `transaksi.pesanan_id` = perubahan skema.
2. **FK ganda** `fk_transaksi_admin` dan `fk_transaksi_dicatat_oleh` pada kolom yang sama (sisa rename) — perlu drop salah satu (perubahan skema).
3. **Route demo** `GET /api/admin/profile` & `GET /api/admin/admin-only` — penghapusan mengubah permukaan API.
4. **CORS wildcard** `app.use(cors())` sementara `CORS_ORIGIN` tidak dipakai — perubahan kebijakan keamanan/behavior.
5. **`POST /api/bookings` dan `POST /api/pesanan/from-cart` tanpa `authorize`** — pengetatan peran mengubah hak akses.

---

## F. Tidak dapat diverifikasi

- Perilaku runtime Android (tidak ada JDK/Android SDK di environment ini) — lihat `docs/audit-kepatuhan.md` di repo Android.
- Smoke hanya dijalankan pada DB tes `kk_fishing_test` (server uji 3005); DB development tidak direset.

## G. Kesimpulan

Backend **siap secara fungsi dan tes** (294 tes + 109 smoke lulus, tidak ada rahasia ter-commit, tidak ada pelanggaran kode terlarang yang tersisa kecuali butir menunggu keputusan di E). **Belum bisa disebut 100% patuh** karena: (1) cakupan foreign key belum memenuhi "entitas berelasi" secara meyakinkan, (2) dua route demo masih ada, (3) CORS wildcard, (4) konflik aturan role (C vs RBAC v3). Empat hal itu menunggu keputusan pemilik karena mengubah skema/hak akses/kebijakan.
