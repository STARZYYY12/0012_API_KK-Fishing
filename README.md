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
| PATCH | `/api/bookings/:id/status` | Update status booking | Bearer ADMIN/KASIR |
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
| PATCH | `/api/pesanan/:id/cancel` | Batalkan pesanan sebelum DIPROSES + kembalikan stok | Bearer ADMIN/KASIR |
| GET | `/api/transaksi` | Daftar transaksi + filter `status`, `metodeBayar`, `dari`, `sampai` | Bearer ADMIN |
| GET | `/api/transaksi/:id` | Detail transaksi | Bearer ADMIN |
| POST | `/api/transaksi` | Catat transaksi untuk **pesanan ATAU booking** (total dihitung server) | Bearer ADMIN |
| PATCH | `/api/transaksi/:id/status` | Tandai `LUNAS` / `BELUM_LUNAS` (isi `dibayar_pada`) | Bearer ADMIN |
| POST | `/api/transaksi/:id/bukti` | Upload bukti bayar (JPEG/PNG maks 2 MB, hanya TRANSFER) | Bearer ADMIN |
| GET | `/api/transaksi/:id/bukti` | Lihat file bukti bayar | Bearer ADMIN |

> Transaksi hanya untuk **ADMIN** (KASIR & CUSTOMER 403). Tidak ada endpoint ubah nominal atau hapus transaksi.

## Tabel (10)

`users, refresh_tokens, kolam, booking, kategori, produk_kantin, pesanan, detail_pesanan, transaksi, keranjang_belanja`.

> `hasil_pancing` di-drop (backup: tabel `hasil_pancing_backup`, 0 baris). Enum `pesanan.status` memakai `DIBATALKAN`.
>
> Struktur kolom lengkap tiap tabel (setara `\d`): [`docs/schema-database.md`](docs/schema-database.md) — dibuat ulang dengan `node scripts/describe-db.js`.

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
