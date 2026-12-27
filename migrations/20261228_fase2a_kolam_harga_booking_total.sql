-- Fase 2 (1/2): tarif kolam + snapshot total harga booking.
-- Idempotent: aman dijalankan berulang oleh migrations/run-migrations.js.

-- 1) Tarif sewa kolam per jam (dipakai untuk menghitung total booking & transaksi).
ALTER TABLE kolam ADD COLUMN IF NOT EXISTS harga NUMERIC(12, 2) NOT NULL DEFAULT 0;

-- 2) Snapshot total harga booking, dihitung server saat booking dibuat:
--    total_harga = kolam.harga x durasi (jam_selesai - jam_mulai, dalam jam).
--    Nama tabel fisik: bookings (Sequelize mempluralkan tableName 'booking').
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS total_harga NUMERIC(12, 2) NOT NULL DEFAULT 0;

-- 3) Backfill booking lama yang belum punya total (0 / NULL):
--    dihitung dari tarif kolam saat ini x durasi booking.
UPDATE bookings b
SET total_harga = ROUND(
      k.harga * (EXTRACT(EPOCH FROM (b.jam_selesai - b.jam_mulai)) / 3600.0),
      2
    )
FROM kolam k
WHERE k.id = b.kolam_id
  AND (b.total_harga IS NULL OR b.total_harga = 0)
  AND b.jam_mulai IS NOT NULL
  AND b.jam_selesai IS NOT NULL
  AND b.jam_selesai > b.jam_mulai
  AND k.harga > 0;

-- 4) Booking lama yang durasinya tidak valid / kolam belum punya tarif tetap dibiarkan 0
--    (bukan NULL) supaya laporan tidak pecah; admin tinggal set tarif kolam lalu lengkapi.
UPDATE bookings SET total_harga = 0 WHERE total_harga IS NULL;
