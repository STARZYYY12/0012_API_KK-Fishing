-- Sistem kolam + jadwal sesi mancing yang ditentukan ADMIN.
--   sistem = 'SESI'   -> kolam dengan jadwal sesi tetap (mis. galatama lele 14:00-17:00 & 20:00-23:00)
--   sistem = 'KILOAN' -> kolam buka terus, pembayaran dihitung per kg hasil tangkapan
-- Idempotent: aman dijalankan berulang oleh migrations/run-migrations.js.

-- 1) Sistem kolam.
ALTER TABLE kolam ADD COLUMN IF NOT EXISTS sistem VARCHAR(10) NOT NULL DEFAULT 'SESI';
ALTER TABLE kolam DROP CONSTRAINT IF EXISTS chk_kolam_sistem;
ALTER TABLE kolam ADD CONSTRAINT chk_kolam_sistem CHECK (sistem IN ('SESI', 'KILOAN'));

-- 2) Jadwal sesi per kolam (dipakai berulang setiap hari, bukan per tanggal).
CREATE TABLE IF NOT EXISTS sesi_kolam (
  id SERIAL PRIMARY KEY,
  kolam_id INTEGER NOT NULL REFERENCES kolam(id) ON DELETE CASCADE,
  nama VARCHAR(50) NOT NULL,
  jam_mulai TIME NOT NULL,
  jam_selesai TIME NOT NULL,
  is_aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_sesi_jam CHECK (jam_selesai > jam_mulai)
);

-- Nama sesi unik per kolam (mis. "Sesi 1" tidak boleh dobel di kolam yang sama).
CREATE UNIQUE INDEX IF NOT EXISTS ux_sesi_kolam_nama ON sesi_kolam (kolam_id, nama);

-- 3) Booking boleh menunjuk sesi yang dipakai (NULL untuk kolam kiloan / data lama).
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS sesi_id INTEGER;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS fk_bookings_sesi;
ALTER TABLE bookings ADD CONSTRAINT fk_bookings_sesi
  FOREIGN KEY (sesi_id) REFERENCES sesi_kolam(id) ON DELETE SET NULL;
