-- RBAC versi 3: transaksi dicatat oleh KASIR.
-- 1) Rename kolom transaksi.admin_id -> transaksi.dicatat_oleh (RENAME COLUMN, bukan kolom baru).
-- 2) metode_bayar boleh NULL (bayar nanti) dengan CHECK; LUNAS wajib punya metode.
-- Idempoten: aman dijalankan berulang oleh runner migration.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'transaksi' AND column_name = 'admin_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'transaksi' AND column_name = 'dicatat_oleh'
  ) THEN
    -- Kedua kolom ada (mis. tabel dibuat dari model lalu migration lama menambah admin_id):
    -- salin nilainya lalu buang kolom lama supaya hanya tersisa satu kolom.
    UPDATE transaksi SET dicatat_oleh = admin_id WHERE dicatat_oleh IS NULL;
    ALTER TABLE transaksi DROP COLUMN admin_id;
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'transaksi' AND column_name = 'admin_id'
  ) THEN
    ALTER TABLE transaksi RENAME COLUMN admin_id TO dicatat_oleh;
  END IF;
END $$;

-- Pastikan kolomnya ada walau database dibuat dari model (tanpa langkah rename di atas).
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS dicatat_oleh INTEGER;

-- Metode pembayaran opsional (NULL = belum dibayar / "bayar nanti").
ALTER TABLE transaksi ALTER COLUMN metode_bayar DROP NOT NULL;

ALTER TABLE transaksi DROP CONSTRAINT IF EXISTS chk_transaksi_metode;
ALTER TABLE transaksi ADD CONSTRAINT chk_transaksi_metode
  CHECK (metode_bayar IS NULL OR metode_bayar IN ('TUNAI', 'TRANSFER'));

-- Transaksi LUNAS wajib punya metode pembayaran (Kasir menerima uang).
ALTER TABLE transaksi DROP CONSTRAINT IF EXISTS chk_transaksi_lunas_metode;
ALTER TABLE transaksi ADD CONSTRAINT chk_transaksi_lunas_metode
  CHECK (status <> 'LUNAS' OR metode_bayar IS NOT NULL);

-- FK lama ikut terbawa saat RENAME; pastikan nama kolom referensi konsisten.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_transaksi_dicatat_oleh'
  ) THEN
    BEGIN
      ALTER TABLE transaksi
        ADD CONSTRAINT fk_transaksi_dicatat_oleh
        FOREIGN KEY (dicatat_oleh) REFERENCES users (id) ON DELETE RESTRICT;
    EXCEPTION WHEN others THEN
      -- Lewati bila FK lama masih ada dengan nama lain (rename kolom sudah menjaga relasi).
      NULL;
    END;
  END IF;
END $$;
