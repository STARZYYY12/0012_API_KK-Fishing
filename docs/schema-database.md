# Struktur Database KK Fishing

Database: `KK_Fishing` — dibuat otomatis oleh `scripts/describe-db.js` (setara `\d` di psql).

## users

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('users_id_seq'::regclass) |
| kode | varchar | ya | - |
| name | varchar | TIDAK | - |
| email | varchar | TIDAK | - |
| password_hash | varchar | TIDAK | - |
| role | enum_users_role | ya | 'CUSTOMER'::enum_users_role |
| is_active | boolean | ya | true |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `users_email_key` (UNIQUE (email)); `users_kode_key` (UNIQUE (kode)); `users_pkey` (PRIMARY KEY (id))

Index: `users_email_key`, `users_kode_key`, `users_pkey`

## refresh_tokens

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('refresh_tokens_id_seq'::regclass) |
| token | varchar | TIDAK | - |
| user_id | integer | TIDAK | - |
| expires_at | timestamptz | TIDAK | - |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `refresh_tokens_pkey` (PRIMARY KEY (id)); `refresh_tokens_token_key` (UNIQUE (token))

Index: `refresh_tokens_pkey`, `refresh_tokens_token_key`

## kolam

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('kolam_id_seq'::regclass) |
| kode | varchar | ya | - |
| nama | varchar | TIDAK | - |
| jenis_ikan | varchar | ya | - |
| kapasitas | integer | ya | 0 |
| status | enum_kolam_status | ya | 'TERSEDIA'::enum_kolam_status |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |
| harga | numeric | TIDAK | 0 |
| durasi_jam | integer | TIDAK | 1 |
| sistem | varchar | TIDAK | 'SESI'::character varying |
| jam_buka | time | ya | - |
| jam_tutup | time | ya | - |

Constraint: `chk_kolam_durasi` (CHECK (((durasi_jam >= 1) AND (durasi_jam <= 24)))); `chk_kolam_jam_operasional` (CHECK (((((sistem)::text = 'KILOAN'::text) AND (jam_buka IS NOT NULL) AND (jam_tutup IS NOT NULL) AND (jam_buka < jam_tutup)) OR (((sistem)::text = 'SESI'::text) AND (jam_buka IS NULL) AND (jam_tutup IS NULL))))); `chk_kolam_sistem` (CHECK (((sistem)::text = ANY ((ARRAY['SESI'::character varying, 'KILOAN'::character varying])::text[])))); `kolam_kode_key` (UNIQUE (kode)); `kolam_pkey` (PRIMARY KEY (id))

Index: `kolam_kode_key`, `kolam_pkey`

## bookings

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('bookings_id_seq'::regclass) |
| kode | varchar | ya | - |
| user_id | integer | TIDAK | - |
| kolam_id | integer | TIDAK | - |
| tanggal | date | TIDAK | - |
| jam_mulai | time | ya | - |
| jam_selesai | time | ya | - |
| status | enum_bookings_status | ya | 'PENDING'::enum_bookings_status |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |
| total_harga | numeric | TIDAK | 0 |
| sesi_id | integer | ya | - |

Constraint: `bookings_kode_key` (UNIQUE (kode)); `bookings_pkey` (PRIMARY KEY (id)); `fk_bookings_sesi` (FOREIGN KEY (sesi_id) REFERENCES sesi_kolam(id) ON DELETE SET NULL)

Index: `bookings_kode_key`, `bookings_pkey`

## kategori

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('kategori_id_seq'::regclass) |
| kode | varchar | ya | - |
| nama | varchar | TIDAK | - |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `kategori_kode_key` (UNIQUE (kode)); `kategori_pkey` (PRIMARY KEY (id))

Index: `kategori_kode_key`, `kategori_pkey`

## produk_kantin

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('produk_kantin_id_seq'::regclass) |
| kode | varchar | ya | - |
| nama | varchar | TIDAK | - |
| kategori_id | integer | TIDAK | - |
| harga | numeric | TIDAK | - |
| stok | integer | ya | 0 |
| foto_url | varchar | ya | - |
| is_aktif | boolean | ya | true |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `produk_kantin_kode_key` (UNIQUE (kode)); `produk_kantin_pkey` (PRIMARY KEY (id))

Index: `produk_kantin_kode_key`, `produk_kantin_pkey`

## keranjang_belanja

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('keranjang_belanja_id_seq'::regclass) |
| user_id | integer | TIDAK | - |
| produk_kantin_id | integer | TIDAK | - |
| jumlah | integer | TIDAK | 1 |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `keranjang_belanja_pkey` (PRIMARY KEY (id))

Index: `keranjang_belanja_pkey`

## pesanan

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('pesanan_id_seq'::regclass) |
| kode | varchar | ya | - |
| booking_id | integer | TIDAK | - |
| kolam_id | integer | TIDAK | - |
| user_id | integer | TIDAK | - |
| status | enum_pesanan_status | ya | 'PENDING'::enum_pesanan_status |
| total_harga | numeric | ya | 0 |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |
| nomor_lapak | integer | TIDAK | - |

Constraint: `chk_pesanan_nomor_lapak_positif` (CHECK ((nomor_lapak > 0))); `pesanan_kode_key` (UNIQUE (kode)); `pesanan_pkey` (PRIMARY KEY (id))

Index: `pesanan_kode_key`, `pesanan_pkey`

## detail_pesanan

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('detail_pesanan_id_seq'::regclass) |
| pesanan_id | integer | TIDAK | - |
| produk_kantin_id | integer | TIDAK | - |
| jumlah | integer | TIDAK | - |
| harga_satuan | numeric | TIDAK | - |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |

Constraint: `detail_pesanan_pkey` (PRIMARY KEY (id))

Index: `detail_pesanan_pkey`

## transaksi

| kolom | tipe | null | default |
|---|---|---|---|
| id | integer | TIDAK | nextval('transaksi_id_seq'::regclass) |
| kode | varchar | ya | - |
| pesanan_id | integer | ya | - |
| metode_bayar | enum_transaksi_metode_bayar | ya (NULL = bayar nanti) | - |
| status | enum_transaksi_status | TIDAK | 'BELUM_LUNAS'::enum_transaksi_status |
| total_bayar | numeric | TIDAK | - |
| created_at | timestamptz | TIDAK | - |
| updated_at | timestamptz | TIDAK | - |
| booking_id | integer | ya | - |
| dicatat_oleh | integer | TIDAK | - |
| bukti_bayar | varchar | ya | - |
| dibayar_pada | timestamptz | ya | - |
| berat_kg | numeric | ya | - |

Constraint: `chk_transaksi_lunas_metode` (CHECK ((status <> 'LUNAS') OR (metode_bayar IS NOT NULL))); `chk_transaksi_metode` (CHECK ((metode_bayar IS NULL) OR (metode_bayar = ANY (ARRAY['TUNAI','TRANSFER'])))); `fk_transaksi_dicatat_oleh` (FOREIGN KEY (dicatat_oleh) REFERENCES users(id) ON DELETE RESTRICT); `chk_transaksi_berat_hanya_booking` (CHECK (((berat_kg IS NULL) OR (pesanan_id IS NULL)))); `chk_transaksi_berat_positif` (CHECK (((berat_kg IS NULL) OR (berat_kg > (0)::numeric)))); `chk_transaksi_target` (CHECK (((pesanan_id IS NOT NULL) <> (booking_id IS NOT NULL)))); `fk_transaksi_booking` (FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT); `transaksi_kode_key` (UNIQUE (kode)); `transaksi_pkey` (PRIMARY KEY (id))

Index: `transaksi_kode_key`, `transaksi_pkey`, `ux_transaksi_booking`, `ux_transaksi_kode`, `ux_transaksi_pesanan`

Index parsial: `ux_transaksi_booking` → USING btree (booking_id) WHERE (booking_id IS NOT NULL); `ux_transaksi_pesanan` → USING btree (pesanan_id) WHERE (pesanan_id IS NOT NULL)

## Enum

| tipe | nilai |
|---|---|
| enum_bookings_status | PENDING, DISETUJUI, BERLANGSUNG, SELESAI, DIBATALKAN |
| enum_kolam_sistem | SESI, KILOAN |
| enum_kolam_status | TERSEDIA, PENGGUNAAN, TERPAKAI |
| enum_pesanan_status | PENDING, DITERIMA, DIPROSES, SIAP_DIANTAR, SELESAI, DIBATALKAN |
| enum_transaksi_metode_bayar | TUNAI, TRANSFER |
| enum_transaksi_status | LUNAS, BELUM_LUNAS |
| enum_users_role | CUSTOMER, ADMIN, KASIR |

## Catatan RBAC versi 3 (transaksi & pembayaran)

- `transaksi.dicatat_oleh` (dulu `admin_id`, di-*rename* lewat migration, bukan kolom baru) berisi id **KASIR** yang memicu pembuatan atau pelunasan transaksi.
- `transaksi.metode_bayar` boleh NULL = "bayar nanti" (`BELUM_LUNAS`). CHECK `chk_transaksi_lunas_metode` mewajibkan metode saat `status = 'LUNAS'`; CHECK `chk_transaksi_metode` membatasi nilainya ke `TUNAI`/`TRANSFER`.
- Transaksi dibuat **server** secara otomatis dan atomik: booking SESI saat `DISETUJUI -> BERLANGSUNG` (dibayar di muka), booking KILOAN saat `BERLANGSUNG -> SELESAI` (wajib `berat_kg`, total = berat x `kolam.harga`), pesanan saat status menjadi `SELESAI`. Tidak ada kolom/tabel baru.
- `GET /api/laporan/pendapatan` mengembalikan `deretHarian` (semua hari pada rentang, hari kosong = 0) selain `totalPendapatan`/`perPeriode`; default 7 hari terakhir, maksimal 90 hari.
