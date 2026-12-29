// Skrip KHUSUS DEVELOPMENT: membersihkan kolam yang tidak dipakai (default KF002 "Kolam Lele B")
// beserta seluruh data turunannya. BUKAN migration berversi.
//
// Pakai: npm run dev:cleanup            (kode default KF002)
//        CLEANUP_KODE=KF00X npm run dev:cleanup
//
// Aturan:
//  - menolak jalan bila NODE_ENV=production
//  - mencetak jumlah baris yang akan dihapus per tabel SEBELUM menghapus
//  - semua penghapusan dalam SATU transaksi database (gagal = rollback total)
//  - hanya menyentuh kolam target; kolam lain tidak diapa-apakan
require('dotenv').config();
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Booking = require('../models/booking');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const Transaksi = require('../models/transaksi');

const KODE_TARGET = process.env.CLEANUP_KODE || 'KF002';

const idList = (arr) => (arr.length > 0 ? arr : [0]);

(async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error('DITOLAK: skrip cleanup hanya untuk development, bukan NODE_ENV=production.');
    process.exit(1);
  }

  console.log('Database:', process.env.DB_NAME);
  console.log('Kolam target:', KODE_TARGET);

  const kolam = await Kolam.findOne({ where: { kode: KODE_TARGET } });
  if (!kolam) {
    console.log(`- kolam ${KODE_TARGET} tidak ada; tidak ada yang dihapus.`);
    const semua = await Kolam.findAll({ order: [['kode', 'ASC']] });
    console.log(`Sisa kolam (${semua.length}): ${semua.map((k) => `${k.kode} ${k.nama}`).join(', ')}`);
    await sequelize.close();
    return;
  }

  const bookingIds = (await Booking.findAll({ where: { kolamId: kolam.id }, attributes: ['id'] }))
    .map((b) => b.id);
  const pesananIds = (await Pesanan.findAll({
    where: { [Op.or]: [{ kolamId: kolam.id }, { bookingId: { [Op.in]: idList(bookingIds) } }] },
    attributes: ['id'],
  })).map((p) => p.id);

  const ringkasan = {
    transaksi: await Transaksi.count({
      where: {
        [Op.or]: [
          { bookingId: { [Op.in]: idList(bookingIds) } },
          { pesananId: { [Op.in]: idList(pesananIds) } },
        ],
      },
    }),
    detail_pesanan: await DetailPesanan.count({ where: { pesananId: { [Op.in]: idList(pesananIds) } } }),
    pesanan: pesananIds.length,
    bookings: bookingIds.length,
    sesi_kolam: await SesiKolam.count({ where: { kolamId: kolam.id } }),
    kolam: 1,
  };

  console.log(`\nBaris yang akan dihapus untuk ${kolam.kode} "${kolam.nama}" (id=${kolam.id}):`);
  Object.entries(ringkasan).forEach(([tabel, n]) => console.log(`  ${tabel.padEnd(14)} ${n}`));

  const t = await sequelize.transaction();
  try {
    await Transaksi.destroy({
      where: {
        [Op.or]: [
          { bookingId: { [Op.in]: idList(bookingIds) } },
          { pesananId: { [Op.in]: idList(pesananIds) } },
        ],
      },
      transaction: t,
    });
    await DetailPesanan.destroy({ where: { pesananId: { [Op.in]: idList(pesananIds) } }, transaction: t });
    await Pesanan.destroy({ where: { id: { [Op.in]: idList(pesananIds) } }, transaction: t });
    await Booking.destroy({ where: { kolamId: kolam.id }, transaction: t });
    await SesiKolam.destroy({ where: { kolamId: kolam.id }, transaction: t });
    await Kolam.destroy({ where: { id: kolam.id }, transaction: t });
    await t.commit();
    console.log('\nSelesai: data kolam target dihapus dalam satu transaksi.');
  } catch (err) {
    await t.rollback();
    console.error('GAGAL, semua perubahan di-rollback:', err.message);
    await sequelize.close();
    process.exit(1);
  }

  const semua = await Kolam.findAll({ order: [['kode', 'ASC']] });
  console.log(`Sisa kolam (${semua.length}): ${semua.map((k) => `${k.kode} ${k.nama}`).join(', ')}`);
  if (semua.length !== 2) {
    console.warn('PERINGATAN: jumlah kolam bukan 2 — cek manual apakah ada kolam lain di database.');
  }

  await sequelize.close();
})().catch(async (err) => {
  console.error('CLEANUP GAGAL:', err.message);
  await sequelize.close();
  process.exit(1);
});
