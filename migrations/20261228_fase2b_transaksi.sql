-- Fase 2 (2/2): skema tabel transaksi baru.
--   - transaksi boleh untuk pesanan ATAU booking (tepat salah satu) -> CHECK constraint
--   - metode bayar: TUNAI / TRANSFER (menggantikan CASH / QRIS / E_WALLET)
--   - status: BELUM_LUNAS / LUNAS, default BELUM_LUNAS
--   - dibayar_pada: diisi saat status menjadi LUNAS (dasar laporan pendapatan),
--     menggantikan tanggal_bayar supaya tidak ada kolom ganda
--   - bukti_bayar: path file lokal (uploads/), opsional, hanya untuk TRANSFER
--   - admin_id: admin yang mencatat (jejak audit)
--   - satu pesanan / satu booking hanya boleh punya satu transaksi
-- Idempotent: aman dijalankan berulang oleh migrations/run-migrations.js.

-- 1) Kolom baru
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS booking_id INTEGER;
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS admin_id INTEGER;
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS bukti_bayar VARCHAR(255);
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS dibayar_pada TIMESTAMPTZ;

-- 2) pesanan_id boleh NULL (transaksi khusus sewa kolam tanpa pesanan kantin)
ALTER TABLE transaksi ALTER COLUMN pesanan_id DROP NOT NULL;

-- 3) metode_bayar: enum lama (CASH/QRIS/E_WALLET) -> enum baru (TUNAI/TRANSFER)
ALTER TABLE transaksi ALTER COLUMN metode_bayar DROP DEFAULT;
ALTER TABLE transaksi ALTER COLUMN metode_bayar TYPE VARCHAR(20) USING metode_bayar::text;
DROP TYPE IF EXISTS enum_transaksi_metode_bayar;
CREATE TYPE enum_transaksi_metode_bayar AS ENUM ('TUNAI', 'TRANSFER');
ALTER TABLE transaksi ALTER COLUMN metode_bayar TYPE enum_transaksi_metode_bayar
  USING (CASE UPPER(metode_bayar)
           WHEN 'CASH' THEN 'TUNAI'
           WHEN 'TUNAI' THEN 'TUNAI'
           WHEN 'QRIS' THEN 'TRANSFER'
           WHEN 'E_WALLET' THEN 'TRANSFER'
           WHEN 'TRANSFER' THEN 'TRANSFER'
         END)::enum_transaksi_metode_bayar;
ALTER TABLE transaksi ALTER COLUMN metode_bayar SET NOT NULL;

-- 4) status: default BELUM_LUNAS dan wajib terisi
UPDATE transaksi SET status = 'BELUM_LUNAS' WHERE status IS NULL;
ALTER TABLE transaksi ALTER COLUMN status SET DEFAULT 'BELUM_LUNAS';
ALTER TABLE transaksi ALTER COLUMN status SET NOT NULL;

-- 5) tanggal_bayar -> dibayar_pada (satu kolom saja, tidak dobel)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'transaksi' AND column_name = 'tanggal_bayar'
  ) THEN
    UPDATE transaksi
    SET dibayar_pada = (tanggal_bayar::timestamp AT TIME ZONE 'Asia/Jakarta')
    WHERE dibayar_pada IS NULL
      AND tanggal_bayar IS NOT NULL
      AND status = 'LUNAS';
    ALTER TABLE transaksi DROP COLUMN tanggal_bayar;
  END IF;
END $$;

-- 6) kode transaksi (TRX001, ...) unik
UPDATE transaksi SET kode = 'TRX' || LPAD(id::text, 3, '0') WHERE kode IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_transaksi_kode ON transaksi (kode);

-- 7) Tepat salah satu: pesanan ATAU booking
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_transaksi_target') THEN
    ALTER TABLE transaksi ADD CONSTRAINT chk_transaksi_target
      CHECK ((pesanan_id IS NOT NULL) <> (booking_id IS NOT NULL));
  END IF;
END $$;

-- 8) Cegah pembayaran ganda: satu pesanan & satu booking hanya satu transaksi
CREATE UNIQUE INDEX IF NOT EXISTS ux_transaksi_pesanan ON transaksi (pesanan_id) WHERE pesanan_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_transaksi_booking ON transaksi (booking_id) WHERE booking_id IS NOT NULL;

-- 9) Foreign key
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_transaksi_booking') THEN
    ALTER TABLE transaksi ADD CONSTRAINT fk_transaksi_booking
      FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_transaksi_admin') THEN
    ALTER TABLE transaksi ADD CONSTRAINT fk_transaksi_admin
      FOREIGN KEY (admin_id) REFERENCES users (id) ON DELETE RESTRICT;
  END IF;
END $$;

-- 10) admin_id wajib: isi dari admin pertama kalau ada data lama, lalu SET NOT NULL bila bersih
UPDATE transaksi
SET admin_id = (SELECT id FROM users WHERE role = 'ADMIN' ORDER BY id LIMIT 1)
WHERE admin_id IS NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM transaksi WHERE admin_id IS NULL) THEN
    ALTER TABLE transaksi ALTER COLUMN admin_id SET NOT NULL;
  END IF;
END $$;
