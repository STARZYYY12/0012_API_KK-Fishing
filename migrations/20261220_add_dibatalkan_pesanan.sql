-- Tambah status DIBATALKAN (ejaan benar) pada enum status pesanan.
-- IF NOT EXISTS agar aman dijalankan ulang.
ALTER TYPE enum_pesanan_status ADD VALUE IF NOT EXISTS 'DIBATALKAN';
