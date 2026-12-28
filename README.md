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
| POST | `/api/auth/refresh` | Refresh access token | — |
| GET | `/api/profile` | Profil user | Bearer |
| GET | `/api/kolam` | Daftar kolam | — |
| POST | `/api/kolam` | Tambah kolam (termasuk `harga` tarif per jam) | Bearer ADMIN |
| PUT | `/api/kolam/:id` | Update kolam (`harga` ikut) | Bearer ADMIN |
| DELETE | `/api/kolam/:id` | Hapus kolam | Bearer ADMIN |
| GET | `/api/bookings` | Daftar booking | Bearer |
| POST | `/api/bookings` | Buat booking (`total_harga` dihitung server = tarif kolam x durasi) | Bearer |
| PATCH | `/api/bookings/:id/status` | Update status booking | Bearer ADMIN |
| PATCH | `/api/bookings/:id/cancel` | Batalkan booking (role: customer=PENDING, admin=PENDING/DISETUJUI, kasir=403) | Bearer ADMIN/CUSTOMER |
| GET | `/api/kategori` | Daftar kategori kantin | — |
| POST | `/api/kategori` | Tambah kategori | Bearer ADMIN |
| GET | `/api/produk` | Daftar produk kantin | — |
| POST | `/api/produk` | Tambah produk | Bearer ADMIN |
| GET | `/api/keranjang` | Lihat keranjang | — |
| POST | `/api/keranjang` | Tambah ke keranjang | — |
| GET | `/api/pesanan` | Daftar pesanan | Bearer |
| POST | `/api/pesanan/from-cart` | Buat pesanan dari keranjang (stok terkurangi atomik) | Bearer |
| PATCH | `/api/pesanan/:id/status` | Update status pesanan | Bearer ADMIN/KASIR |
| PATCH | `/api/pesanan/:id/cancel` | Batalkan pesanan sebelum DIPROSES + kembalikan stok | Bearer KASIR |
| GET | `/api/transaksi` | Daftar transaksi + filter `status`, `metodeBayar`, `dari`, `sampai` | Bearer ADMIN |
| GET | `/api/transaksi/:id` | Detail transaksi | Bearer ADMIN |
| POST | `/api/transaksi` | Catat transaksi untuk **pesanan ATAU booking** (total dihitung server) | Bearer ADMIN |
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
   Membuat: 1 ADMIN, 1 KASIR, 2 kolam (dengan tarif/jam), 2 kategori, 5 produk kantin.
   ```
   ADMIN  admin@kkfishing.local / Admin12345!
   KASIR  kasir@kkfishing.local  / Kasir12345!
   ```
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

## Catatan

- `kode` (KF001, KP001, dll) terpisah dari auto-increment `id`.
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
