// Jalankan migration Fase 2 pada database TES (kk_fishing_test).
// Sequelize sync membangun tabel dari model, sedangkan CHECK constraint dan
// unique index dibuat oleh migration SQL — jadi tes benar-benar menguji SQL migration.
const fs = require('fs');
const path = require('path');

const MIGRATIONS_FASE2 = [
  '20261228_fase2a_kolam_harga_booking_total.sql',
  '20261228_fase2b_transaksi.sql',
];

async function applyMigrationsFase2(sequelize) {
  for (const file of MIGRATIONS_FASE2) {
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'migrations', file), 'utf8');
    await sequelize.query(sql);
  }
}

module.exports = { applyMigrationsFase2, MIGRATIONS_FASE2 };
