// Pengaman tes: tes TIDAK BOLEH menyentuh database development.
// sync({ force: true }) menghapus seluruh tabel, jadi pastikan DB_NAME berakhiran _test
// SEBELUM fungsi ini dipanggil.
function pastikanDbTest(sequelize) {
  const namaDb = String((sequelize && sequelize.config && sequelize.config.database) || '');
  if (!namaDb) {
    throw new Error('Nama database tidak terbaca; tes dibatalkan demi keamanan.');
  }
  if (!namaDb.endsWith('_test')) {
    throw new Error(
      `DITOLAK: tes mencoba menjalankan sync({force:true}) pada database "${namaDb}". ` +
        'Hanya database yang berakhiran "_test" yang boleh di-reset (mis. kk_fishing_test).'
    );
  }
  return namaDb;
}

module.exports = { pastikanDbTest };
