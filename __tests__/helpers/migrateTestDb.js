// Jalankan migration Fase 2 pada database TES (kk_fishing_test).
// Sequelize sync membangun tabel dari model, sedangkan CHECK constraint dan
// unique index dibuat oleh migration SQL — jadi tes benar-benar menguji SQL migration.
const fs = require('fs');
const path = require('path');

const MIGRATIONS_FASE2 = [
  '20261228_fase2a_kolam_harga_booking_total.sql',
  '20261228_fase2b_transaksi.sql',
];

// Migration yang menambah aturan baru (berat_kg transaksi kiloan, nomor_lapak pesanan).
const MIGRATIONS_FASE5 = [
  '20261229_fase5_berat_lapak.sql',
  '20261229_fase5b_rbac_v3.sql',
];

async function jalankanDaftar(sequelize, daftar) {
  for (const file of daftar) {
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'migrations', file), 'utf8');
    await sequelize.query(sql);
  }
}

async function applyMigrationsFase2(sequelize) {
  await jalankanDaftar(sequelize, MIGRATIONS_FASE2);
}

async function applyMigrationsFase5(sequelize) {
  await jalankanDaftar(sequelize, MIGRATIONS_FASE5);
}

async function applyMigrationsSemua(sequelize) {
  await jalankanDaftar(sequelize, [...MIGRATIONS_FASE2, ...MIGRATIONS_FASE5]);
}

module.exports = {
  applyMigrationsFase2,
  applyMigrationsFase5,
  applyMigrationsSemua,
  MIGRATIONS_FASE2,
  MIGRATIONS_FASE5,
};
