-- Fase 5: transaksi kiloan berbasis berat (berat_kg) + nomor lapak pada pesanan.
-- Migration ini HARUS bisa dijalankan berulang (runner memutar ulang semua file).

-- ============ 1. transaksi.berat_kg ============
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS berat_kg NUMERIC(10, 2);

-- Berat harus positif bila diisi.
ALTER TABLE transaksi DROP CONSTRAINT IF EXISTS chk_transaksi_berat_positif;
ALTER TABLE transaksi ADD CONSTRAINT chk_transaksi_berat_positif
  CHECK (berat_kg IS NULL OR berat_kg > 0);

-- Berat hanya boleh ada pada transaksi yang menunjuk BOOKING (bukan pesanan kantin).
ALTER TABLE transaksi DROP CONSTRAINT IF EXISTS chk_transaksi_berat_hanya_booking;
ALTER TABLE transaksi ADD CONSTRAINT chk_transaksi_berat_hanya_booking
  CHECK (berat_kg IS NULL OR pesanan_id IS NULL);

-- CHECK tidak bisa membaca tabel lain, jadi aturan "wajib > 0 hanya untuk booking KILOAN
-- dan wajib NULL untuk booking SESI" ditegakkan trigger (tetap di database).
CREATE OR REPLACE FUNCTION cek_berat_kg_transaksi() RETURNS trigger AS $$
DECLARE
  sistem text;
BEGIN
  IF NEW.berat_kg IS NOT NULL AND NEW.pesanan_id IS NOT NULL THEN
    RAISE EXCEPTION 'berat_kg hanya untuk transaksi booking (bukan pesanan)' USING ERRCODE = '23514';
  END IF;

  IF NEW.booking_id IS NOT NULL THEN
    SELECT k.sistem INTO sistem
      FROM bookings b JOIN kolam k ON k.id = b.kolam_id
     WHERE b.id = NEW.booking_id;

    IF sistem IS NULL THEN
      RAISE EXCEPTION 'booking % tidak ditemukan untuk transaksi', NEW.booking_id USING ERRCODE = '23503';
    END IF;

    IF sistem = 'KILOAN' AND (NEW.berat_kg IS NULL OR NEW.berat_kg <= 0) THEN
      RAISE EXCEPTION 'berat_kg wajib > 0 untuk transaksi booking KILOAN' USING ERRCODE = '23514';
    END IF;

    IF sistem <> 'KILOAN' AND NEW.berat_kg IS NOT NULL THEN
      RAISE EXCEPTION 'berat_kg harus NULL untuk transaksi booking SESI' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_transaksi_berat ON transaksi;
CREATE TRIGGER trg_transaksi_berat
  BEFORE INSERT OR UPDATE OF berat_kg, booking_id, pesanan_id ON transaksi
  FOR EACH ROW EXECUTE FUNCTION cek_berat_kg_transaksi();

-- ============ 2. pesanan.nomor_lapak ============
ALTER TABLE pesanan ADD COLUMN IF NOT EXISTS nomor_lapak INTEGER;

-- Data lama: isi lapak 1 supaya kolom bisa dijadikan NOT NULL (tabel dev kosong saat migrasi).
UPDATE pesanan SET nomor_lapak = 1 WHERE nomor_lapak IS NULL;

ALTER TABLE pesanan ALTER COLUMN nomor_lapak SET NOT NULL;

ALTER TABLE pesanan DROP CONSTRAINT IF EXISTS chk_pesanan_nomor_lapak_positif;
ALTER TABLE pesanan ADD CONSTRAINT chk_pesanan_nomor_lapak_positif CHECK (nomor_lapak > 0);

-- Batas atas (kapasitas kolam) bergantung pada booking -> divalidasi server di controller.
