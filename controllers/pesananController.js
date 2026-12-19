const { Op } = require('sequelize');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const KeranjangBelanja = require('../models/keranjang_belanja');
const ProdukKantin = require('../models/produk_kantin');
const Booking = require('../models/booking');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

exports.getAll = async (req, res) => {
  try {
    // SRS 4.3: pesanan = Customer(miliknya), Kasir, Admin.
    const where = req.user.role === 'CUSTOMER' ? { userId: req.user.id } : {};
    const data = await Pesanan.findAll({ where });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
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
    res.status(500).json({ success: false, message: err.message });
  }
};

// Buat pesanan dari keranjang belanja (customer). Identitas dari token (REQ-RBAC-4).
exports.createFromCart = async (req, res) => {
  try {
    const { bookingId, kolamId, itemIds } = req.body;
    const userId = req.user.id;
    if (!bookingId || !kolamId || !itemIds || itemIds.length === 0) {
      return res.status(400).json({ success: false, message: 'bookingId, kolamId, dan itemIds wajib diisi' });
    }

    // Booking milik user, belum dibatalkan, dan wajib DISETUJUI atau BERLANGSUNG (SRS BR-4)
    const booking = await Booking.findByPk(bookingId);
    if (!booking || booking.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Booking bukan milik Anda' });
    }
    if (!['DISETUJUI', 'BERLANGSUNG'].includes(booking.status)) {
      return res.status(400).json({ success: false, message: 'Booking harus DISETUJUI atau BERLANGSUNG untuk dipesan' });
    }

    const items = await KeranjangBelanja.findAll({
      where: { id: { [Op.in]: itemIds } },
    });
    if (items.length === 0) {
      return res.status(400).json({ success: false, message: 'Keranjang kosong' });
    }

    const produkIds = items.map((i) => i.produkKantinId);
    const produkList = await ProdukKantin.findAll({ where: { id: { [Op.in]: produkIds } } });
    const hargaMap = {};
    produkList.forEach((p) => { hargaMap[p.id] = Number(p.harga); });

    let totalHarga = 0;
    for (const item of items) {
      totalHarga += Number(item.jumlah) * (hargaMap[item.produkKantinId] || 0);
    }

    const pesanan = await Pesanan.create({ bookingId, kolamId, userId, totalHarga });

    for (const item of items) {
      await DetailPesanan.create({
        pesananId: pesanan.id,
        produkKantinId: item.produkKantinId,
        jumlah: item.jumlah,
        hargaSatuan: hargaMap[item.produkKantinId] || 0,
      });
    }

    await KeranjangBelanja.destroy({ where: { id: { [Op.in]: itemIds } } });

    res.status(201).json({ success: true, data: pesanan });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const data = await Pesanan.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    // Status pesanan diubah kasir/admin (route sudah membatasi ke ADMIN/KASIR)
    if (req.user.role === 'CUSTOMER') return deny(res);
    await data.update({ status: req.body.status });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
