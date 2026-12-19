-- Pastikan enum_pesanan_status memakai ejaan DIBATALKAN (bukan DIBATALKEN). Idempoten:
--   (a) hanya DIBATALKEN        -> rename value
--   (b) DIBATALKEN + DIBATALKAN -> remap baris + buang default + bangun ulang tipe tanpa DIBATALKEN
--   (c) sudah benar            -> no-op
DO $$
DECLARE
  has_ken boolean;
  has_kan boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
                 WHERE t.typname = 'enum_pesanan_status' AND e.enumlabel = 'DIBATALKEN') INTO has_ken;
  SELECT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
                 WHERE t.typname = 'enum_pesanan_status' AND e.enumlabel = 'DIBATALKAN') INTO has_kan;

  IF has_ken AND NOT has_kan THEN
    ALTER TYPE enum_pesanan_status RENAME VALUE 'DIBATALKEN' TO 'DIBATALKAN';
  ELSIF has_ken AND has_kan THEN
    UPDATE pesanan SET status = 'DIBATALKAN' WHERE status = 'DIBATALKEN';
    ALTER TABLE pesanan ALTER COLUMN status DROP DEFAULT;
    ALTER TYPE enum_pesanan_status RENAME TO enum_pesanan_status_old;
    CREATE TYPE enum_pesanan_status AS ENUM ('PENDING','DITERIMA','DIPROSES','SIAP_DIANTAR','SELESAI','DIBATALKAN');
    ALTER TABLE pesanan ALTER COLUMN status TYPE enum_pesanan_status USING status::text::enum_pesanan_status;
    ALTER TABLE pesanan ALTER COLUMN status SET DEFAULT 'PENDING';
    DROP TYPE enum_pesanan_status_old;
  END IF;
END $$;
