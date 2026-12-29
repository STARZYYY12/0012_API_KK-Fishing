const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const KeranjangBelanja = require('../models/keranjang_belanja');
const ProdukKantin = require('../models/produk_kantin');
const Kolam = require('../models/kolam');
const Booking = require('../models/booking');
const { catatTransaksiUntuk, bacaMetode } = require('../utils/transaksiOtomatis');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

exports.getAll = async (req, res) => {
  try {
    // SRS 4.3: pesanan = Customer(miliknya), Kasir, Admin.
    const where = req.user.role === 'CUSTOMER' ? { userId: req.user.id } : {};
    const data = await Pesanan.findAll({ where });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/pesananController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Pesanan.findByPk(req.params.id, {
      include: [{ model: DetailPesanan }],
    });
    if (!data) return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/pesananController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// Buat pesanan dari keranjang (customer). ATOMIK + kunci baris (FOR UPDATE):
// stok dicek & dikurangi dalam satu transaksi, sehingga tidak negatif/salah hitung.
exports.createFromCart = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bookingId, itemIds } = req.body;
    const nomorLapakKirim = req.body.nomorLapak !== undefined ? req.body.nomorLapak : req.body.nomor_lapak;
    const userId = req.user.id;
    if (!bookingId || !itemIds || itemIds.length === 0) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'bookingId dan itemIds wajib diisi' });
    }

    // Booking milik user & wajib DISETUJUI atau BERLANGSUNG (SRS BR-4)
    const booking = await Booking.findByPk(bookingId, { transaction: t });
    if (!booking || booking.userId !== userId) {
      await t.rollback();
      return res.status(403).json({ success: false, message: 'Booking bukan milik Anda' });
    }
    if (!['DISETUJUI', 'BERLANGSUNG'].includes(booking.status)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Booking harus DISETUJUI atau BERLANGSUNG untuk dipesan' });
    }

    // Kolam DITURUNKAN dari booking (bukan dari klien) supaya tidak bisa dipalsukan.
    const kolam = await Kolam.findByPk(booking.kolamId, { transaction: t });
    if (!kolam) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Kolam booking tidak ditemukan' });
    }
    if (req.body.kolamId !== undefined && Number(req.body.kolamId) !== Number(booking.kolamId)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'kolamId harus sama dengan kolam pada booking (diturunkan dari booking)' });
    }
    const kolamId = booking.kolamId;

    // nomorLapak wajib dan harus 1..kapasitas kolam (target pengantaran kasir).
    if (nomorLapakKirim === undefined || nomorLapakKirim === null || nomorLapakKirim === '') {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'nomorLapak wajib diisi' });
    }
    const nomorLapak = Number(nomorLapakKirim);
    if (!Number.isInteger(nomorLapak) || nomorLapak < 1 || nomorLapak > Number(kolam.kapasitas)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `nomorLapak harus bilangan bulat 1-${kolam.kapasitas}`,
      });
    }

    const items = await KeranjangBelanja.findAll({
      // Hanya item keranjang milik pemesan: itemIds orang lain diabaikan/ditolak.
      where: { id: { [Op.in]: itemIds }, userId },
      transaction: t,
    });
    if (items.length !== new Set(itemIds.map(Number)).size) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Ada item keranjang yang bukan milik Anda atau tidak ditemukan' });
    }
    if (items.length === 0) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Keranjang kosong' });
    }

    // Kunci baris produk (satu per id) agar tidak ada perubahan stok bersamaan
    const productIds = [...new Set(items.map((i) => i.produkKantinId))];
    for (const pid of productIds) {
      await sequelize.query(
        'SELECT id FROM produk_kantin WHERE id = :id FOR UPDATE',
        { replacements: { id: pid }, transaction: t }
      );
    }
    const produks = await ProdukKantin.findAll({ where: { id: { [Op.in]: productIds } }, transaction: t });
    const stokMap = {};
    const hargaMap = {};
    produks.forEach((p) => { stokMap[p.id] = p.stok; hargaMap[p.id] = Number(p.harga); });

    for (const item of items) {
      if ((stokMap[item.produkKantinId] || 0) < item.jumlah) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Stok tidak cukup untuk produk id ' + item.produkKantinId });
      }
    }

    let totalHarga = 0;
    for (const item of items) totalHarga += Number(item.jumlah) * (hargaMap[item.produkKantinId] || 0);

    const pesanan = await Pesanan.create({ bookingId, kolamId, userId, nomorLapak, totalHarga }, { transaction: t });

    for (const item of items) {
      await DetailPesanan.create({
        pesananId: pesanan.id,
        produkKantinId: item.produkKantinId,
        jumlah: item.jumlah,
        hargaSatuan: hargaMap[item.produkKantinId] || 0,
      }, { transaction: t });
      await sequelize.query(
        'UPDATE produk_kantin SET stok = stok - :qty WHERE id = :id',
        { replacements: { qty: item.jumlah, id: item.produkKantinId }, transaction: t }
      );
    }

    await KeranjangBelanja.destroy({ where: { id: { [Op.in]: itemIds } }, transaction: t });

    await t.commit();
    res.status(201).json({ success: true, data: pesanan });
  } catch (err) {
    await t.rollback();
    console.error('[controllers/pesananController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// Batalkan pesanan (admin/kasir) sebelum DIPROSES: ATOMIK + kunci baris, stok kembali.
exports.cancel = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const id = req.params.id;

    // Kunci baris pesanan
    const [rows] = await sequelize.query(
      'SELECT id, status FROM pesanan WHERE id = :id FOR UPDATE',
      { replacements: { id }, transaction: t }
    );
    if (rows.length === 0) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }
    const pesananStatus = rows[0].status;

    if (req.user.role !== 'KASIR') {
      await t.rollback();
      return deny(res); // hanya kasir yang membatalkan pesanan
    }
    if (!['PENDING', 'DITERIMA'].includes(pesananStatus)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Pesanan hanya bisa dibatalkan sebelum DIPROSES' });
    }

    const details = await DetailPesanan.findAll({ where: { pesananId: id }, transaction: t });
    const productIds = [...new Set(details.map((d) => d.produkKantinId))];
    for (const pid of productIds) {
      await sequelize.query(
        'SELECT id FROM produk_kantin WHERE id = :id FOR UPDATE',
        { replacements: { id: pid }, transaction: t }
      );
    }
    // Kembalikan stok
    for (const d of details) {
      await sequelize.query(
        'UPDATE produk_kantin SET stok = stok + :qty WHERE id = :id',
        { replacements: { qty: d.jumlah, id: d.produkKantinId }, transaction: t }
      );
    }
    await sequelize.query(
      "UPDATE pesanan SET status = 'DIBATALKAN' WHERE id = :id",
      { replacements: { id }, transaction: t }
    );

    await t.commit();
    res.json({ success: true, data: { id, status: 'DIBATALKAN' } });
  } catch (err) {
    await t.rollback();
    console.error('[controllers/pesananController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.updateStatus = async (req, res) => {
  const t = await sequelize.transaction();
  let selesai = false;
  try {
    // RBAC versi 3: pesanan diproses KASIR (ADMIN hanya baca).
    if (req.user.role !== 'KASIR') {
      await t.rollback();
      selesai = true;
      return deny(res);
    }
    const data = await Pesanan.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!data) {
      await t.rollback();
      selesai = true;
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }
    // DIBATALKAN hanya lewat /cancel (agar stok selalu kembali)
    if (req.body.status === 'DIBATALKAN') {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'Untuk membatalkan, gunakan PATCH /api/pesanan/:id/cancel (stok dikembalikan)' });
    }
    const STATUS_PESANAN = ['PENDING', 'DITERIMA', 'DIPROSES', 'SIAP_DIANTAR', 'SELESAI'];
    const statusBaru = req.body.status;
    if (!STATUS_PESANAN.includes(statusBaru)) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'status harus salah satu: ' + STATUS_PESANAN.join(', ') });
    }
    if (data.status === 'DIBATALKAN') {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'Pesanan sudah dibatalkan' });
    }

    // Transaksi otomatis saat pesanan SELESAI (dipicu KASIR; kasir menerima uang).
    let transaksi = null;
    if (statusBaru === 'SELESAI') {
      const metode = bacaMetode(req.body);
      if (metode.galat) {
        await t.rollback();
        selesai = true;
        return res.status(400).json({ success: false, message: metode.galat });
      }
      const hasil = await catatTransaksiUntuk({
        pesananId: data.id,
        total: Number(data.totalHarga),
        metodeBayar: metode.metode,
        kasirId: req.user.id,
        t,
      });
      transaksi = hasil.transaksi;
    }

    await data.update({ status: statusBaru }, { transaction: t });
    await t.commit();
    selesai = true;
    return res.json({ success: true, data, transaksi });
  } catch (err) {
    if (!selesai) await t.rollback().catch(() => {});
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'Pesanan ini sudah punya transaksi' });
    }
    if (err.name === 'SequelizeDatabaseError' && err.parent && err.parent.code === '23514') {
      return res.status(400).json({ success: false, message: err.parent.message || 'Data transaksi tidak valid' });
    }
    console.error('[controllers/pesananController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
