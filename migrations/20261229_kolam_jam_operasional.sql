-- Jam operasional kolam + kuota per sesi (spesifikasi jadwal sesi & kiloan).
--   SESI   : kolam.jam_buka & jam_tutup HARUS NULL (jam ditentukan jadwal sesi)
--   KILOAN : kolam.jam_buka & jam_tutup WAJIB terisi dan jam_buka < jam_tutup
-- Idempotent: aman dijalankan berulang oleh migrations/run-migrations.js.

-- 1) Jam operasional (hanya dipakai kolam KILOAN).
ALTER TABLE kolam ADD COLUMN IF NOT EXISTS jam_buka TIME;
ALTER TABLE kolam ADD COLUMN IF NOT EXISTS jam_tutup TIME;

-- 2) Backfill kolam KILOAN lama supaya tidak melanggar CHECK di bawah.
UPDATE kolam
SET jam_buka = COALESCE(jam_buka, TIME '08:00'),
    jam_tutup = COALESCE(jam_tutup, TIME '23:00')
WHERE sistem = 'KILOAN';

-- 3) Kolam SESI tidak boleh punya jam operasional (jamnya milik sesi_kolam).
UPDATE kolam SET jam_buka = NULL, jam_tutup = NULL WHERE sistem = 'SESI';

-- 4) CHECK gabungan: satu aturan untuk kedua tipe, tidak ada kolom jam ganda.
ALTER TABLE kolam DROP CONSTRAINT IF EXISTS chk_kolam_jam_operasional;
ALTER TABLE kolam ADD CONSTRAINT chk_kolam_jam_operasional CHECK (
  (
    sistem = 'KILOAN'
    AND jam_buka IS NOT NULL
    AND jam_tutup IS NOT NULL
    AND jam_buka < jam_tutup
  )
  OR (
    sistem = 'SESI'
    AND jam_buka IS NULL
    AND jam_tutup IS NULL
  )
);

-- 5) Kuota peserta per sesi (NULL = pakai kolam.kapasitas).
ALTER TABLE sesi_kolam ADD COLUMN IF NOT EXISTS kuota INTEGER;
ALTER TABLE sesi_kolam DROP CONSTRAINT IF EXISTS chk_sesi_kuota;
ALTER TABLE sesi_kolam ADD CONSTRAINT chk_sesi_kuota CHECK (kuota IS NULL OR kuota > 0);
