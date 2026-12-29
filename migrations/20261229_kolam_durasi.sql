-- Detail kolam yang dikelola admin: jumlah lapak (kapasitas), tarif per jam (harga),
-- durasi standar per sesi (durasi_jam), dan jenis pemancingan (jenis_ikan).
-- Idempotent: aman dijalankan berulang oleh migrations/run-migrations.js.

-- 1) Durasi standar satu sesi sewa kolam, dalam jam.
ALTER TABLE kolam ADD COLUMN IF NOT EXISTS durasi_jam INTEGER NOT NULL DEFAULT 1;

-- 2) Batas nilai yang masuk akal (1 s/d 24 jam).
ALTER TABLE kolam DROP CONSTRAINT IF EXISTS chk_kolam_durasi;
ALTER TABLE kolam ADD CONSTRAINT chk_kolam_durasi CHECK (durasi_jam BETWEEN 1 AND 24);

-- 3) Kolam lama yang durasinya belum masuk akal dibetulkan ke 1 jam.
UPDATE kolam SET durasi_jam = 1 WHERE durasi_jam IS NULL OR durasi_jam < 1 OR durasi_jam > 24;
