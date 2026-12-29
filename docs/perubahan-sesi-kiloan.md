# Perubahan: Jam Sesi & Jam Operasional (SESI / KILOAN)

Dokumen ini mencatat implementasi spesifikasi "jam sesi dan jam operasional" pada backend
KK Fishing, termasuk keputusan yang diambil saat spesifikasi bertemu kode Fase 2-4.
Zona waktu seluruh aturan: **Asia/Jakarta (WIB)**.

## 1. Model data

| Tabel | Kolom | Aturan |
|---|---|---|
| `kolam` | `sistem` | `SESI` atau `KILOAN` (default `SESI`) |
| `kolam` | `jam_buka`, `jam_tutup` (TIME) | **KILOAN**: wajib, `jam_buka < jam_tutup`. **SESI**: wajib NULL |
| `kolam` | `harga` | **SESI**: tarif **per sesi per peserta** (bukan per jam). **KILOAN**: tarif **per kg**. Tidak ada kolom harga kedua |
| `sesi_kolam` | `kolam_id`, `nama`, `jam_mulai`, `jam_selesai`, `is_aktif`, `kuota` | `jam_mulai < jam_selesai`; sesi aktif tidak boleh tumpang tindih; `kuota` NULL = pakai `kolam.kapasitas` |
| `bookings` | `sesi_id` | FK ke `sesi_kolam` (NULL untuk kolam KILOAN) |

CHECK constraint gabungan `chk_kolam_jam_operasional` menjaga aturan jam per tipe di level
database (bukan hanya validasi controller):

```sql
(sistem = 'KILOAN' AND jam_buka IS NOT NULL AND jam_tutup IS NOT NULL AND jam_buka < jam_tutup)
OR (sistem = 'SESI' AND jam_buka IS NULL AND jam_tutup IS NULL)
```

Tidak ada kolom jam ganda: kolam SESI memakai jam dari `sesi_kolam`, kolam KILOAN memakai
`jam_buka`/`jam_tutup`.

## 2. Aturan booking (server-side)

### Kolam SESI
- `sesiId` **wajib**; sesi harus milik kolam itu dan `is_aktif = true`.
- `bookings.total_harga` = `kolam.harga` (tarif **per sesi**), TIDAK dikali durasi, disimpan sebagai
  snapshot saat booking dibuat (booking lama tidak diubah).
- `transaksi.berat_kg` (NUMERIC, Fase 5): **wajib > 0 untuk transaksi booking KILOAN**, wajib NULL untuk
  booking SESI dan transaksi pesanan. Ditegakkan `chk_transaksi_berat_positif`,
  `chk_transaksi_berat_hanya_booking`, dan trigger `trg_transaksi_berat` (CHECK tidak bisa join ke `kolam`).
  `transaksi.total_bayar` KILOAN = `berat_kg x kolam.harga` (per kg), dihitung server.
- `pesanan.nomor_lapak` (INTEGER NOT NULL, Fase 5): target pengantaran 1..kapasitas kolam booking;
  `pesanan.kolam_id` diturunkan server dari booking.
- `bookings.jam_mulai` & `jam_selesai` diisi **server** sebagai snapshot dari sesi.
  Jam yang dikirim klien diabaikan, sehingga riwayat booking tetap benar walau admin
  mengubah jam sesi kemudian.
- Ditolak 400 bila: tanggal sudah lewat, atau pada hari yang sama `sekarang >= jam_mulai` sesi
  ("sudah dimulai atau lewat").
- Kuota: `sesi.kuota` bila terisi, kalau tidak `kolam.kapasitas`; 0 = tanpa batas.
  Booking ditolak 400 bila kuota habis untuk sesi + tanggal itu.
- Satu customer tidak boleh punya dua booking pada sesi + tanggal yang sama.

### Kolam KILOAN
- `tanggal` wajib; `jam_mulai` (jam kedatangan) **opsional**.
- Bila `jam_mulai` diisi: harus `jam_buka <= jam_mulai < jam_tutup`, kalau tidak 400.
- Pada hari yang sama ditolak 400 bila `sekarang >= jam_tutup` ("kolam sudah tutup").
- `jam_selesai` tidak dipakai (disimpan NULL). `total_harga = 0` karena pembayaran
  dihitung per kg saat penimbangan di kasir. Tidak ada cek kuota/bentrok.
- Transaksi untuk booking KILOAN boleh bernilai Rp 0 (kolam SESI tetap ditolak bila total 0).

## 3. Endpoint ketersediaan

`GET /api/kolam/:id/ketersediaan?tanggal=YYYY-MM-DD` (publik, default tanggal hari ini WIB)

- Kolam SESI:
  ```json
  { "tipe": "SESI", "tanggal": "2026-12-29",
    "sesi": [{ "id": 1, "nama": "Sesi 1", "jamMulai": "14:00:00", "jamSelesai": "17:00:00",
               "kuota": 20, "terisi": 0, "sisaKuota": 20, "isAktif": true,
               "bisaDipesan": true, "alasan": null }] }
  ```
- Kolam KILOAN:
  ```json
  { "tipe": "KILOAN", "tanggal": "2026-12-29",
    "jamBuka": "08:00:00", "jamTutup": "23:00:00",
    "kuota": 30, "terisi": 0, "sisaKuota": 30, "bisaDipesan": true, "alasan": null }
  ```
- `alasan` berisi salah satu: `sesi nonaktif`, `tanggal sudah lewat`, `sesi sudah dimulai`,
  `kuota penuh`, `kolam sudah tutup`.
- `terisi` = jumlah booking non-`DIBATALKAN` pada sesi/tanggal tersebut.

## 4. Waktu server yang deterministik (tes)

`utils/waktu.js` menjadi satu-satunya sumber waktu:
- `sekarang()` — `new Date()`, atau dibaca dari `process.env.WAKTU_UJI` bila diisi
  (contoh `2026-12-30T14:30:00+07:00`).
- `bagianWib(date)` — menghasilkan `{ tanggal: 'YYYY-MM-DD', detik }` menurut WIB.
- `tanggalValid(teks)` — menolak tanggal yang tidak ada di kalender (mis. `2026-13-99`).

Tes membekukan waktu lewat `WAKTU_UJI` dan menghapusnya di `afterAll` supaya tidak bocor
ke suite lain (`jest --runInBand` berbagi proses).

## 5. Seed data (development & tes saja)

`npm run seed` — idempotent, tidak jalan otomatis, ditolak bila `NODE_ENV=production`.

- Akun: ADMIN & KASIR memakai kredensial dari `.env`
  (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `KASIR_EMAIL`, `KASIR_PASSWORD`).
  **Tidak ada password yang ditulis di kode atau ikut ter-commit**; `.env.example`
  hanya berisi nama kunci.
- Kolam **Galatama Lele** (SESI): 3 jam/sesi, tarif **Rp100.000 per sesi per peserta**,
  Sesi 1 14:00–17:00 dan Sesi 2 20:00–23:00 (kuota CONTOH 20).
- Kolam **Ikan Mas Kiloan** (KILOAN): jam buka **08:00–23:00**, tarif **Rp35.000 per kg**,
  kapasitas CONTOH 30.
- Nilai kapasitas/harga/kuota adalah contoh dan bisa diubah Admin lewat aplikasi.

## 6. Keputusan & catatan penyimpangan

1. **Harga tetap satu kolom `harga`.** Spesifikasi data usaha final menetapkan SESI = tarif
   **per sesi per peserta** (Galatama Lele Rp100.000) dan KILOAN = tarif **per kg**
   (Ikan Mas Rp35.000). Keduanya disimpan di `kolam.harga` dengan makna berbeda per tipe
   (tidak ada kolom harga ganda); UI memberi label "/ sesi" vs "/ kg".
2. **Transaksi KILOAN memakai berat timbangan.** Sejak Fase 5 (review) kolom `transaksi.berat_kg` ada
   dan total dihitung server = `berat_kg x harga per kg`. Klien tidak boleh mengirim total.
3. **Cleanup data dev** lewat `npm run dev:cleanup` (bukan migration): menghapus kolam target
   (default KF002) beserta sesi, booking, pesanan, detail pesanan, dan transaksi terkait dalam
   satu transaksi DB, mencetak jumlah baris per tabel lebih dulu, menolak `NODE_ENV=production`.
4. **Booking SESI tanpa jadwal kini ditolak.** Sebelumnya kolam SESI tanpa baris `sesi_kolam`
   masih bisa booking manual (kompatibilitas Fase 2). Spesifikasi menyatakan `sesi_id` wajib,
   jadi jalur manual dihapus. Konsekuensi: data lama seperti `KF002` (belum punya sesi)
   tidak bisa dipesan sampai Admin menambah sesi.
5. **Kuota per sesi** ditambahkan pada `sesi_kolam` karena endpoint ketersediaan dan form
   booking diminta menampilkan "jumlah terisi dan sisa kuota". NULL = pakai `kolam.kapasitas`.
6. **Sesi berlaku harian** (bukan per tanggal); permintaan sesi khusus tanggal tertentu tidak
   termasuk daftar ini.

## 7. Bukti uji

`npm test` → 14 suite, **211 tes lulus** (208 + 3 tes skrip cleanup). Tambahan utama pada
`__tests__/jam_operasional.test.js`: CHECK constraint jam operasional, validasi API kolam,
aturan waktu booking SESI/KILOAN dengan `WAKTU_UJI`, kuota sesi penuh, endpoint ketersediaan,
serta seed idempoten dua kali tanpa duplikasi.
