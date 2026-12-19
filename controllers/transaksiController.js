const { Op } = require('sequelize');
const Transaksi = require('../models/transaksi');
const Pesanan = require('../models/pesanan');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

const ownPesananIds = async (userId) => {
  const list = await Pesanan.findAll({ where: { userId }, attributes: ['id'] });
  return list.map((p) => p.id);
};

exports.getAll = async (req, res) => {
  try {
    // SRS B.4/4.3: transaksi = Customer(miliknya) + Admin(semua); Kasir tidak berhak.
    if (req.user.role === 'KASIR') return deny(res);
    const where = {};
    if (req.user.role === 'CUSTOMER') {
      const ids = await ownPesananIds(req.user.id);
      if (ids.length === 0) return res.json({ success: true, data: [] });
      where.pesananId = { [Op.in]: ids };
    }
    const data = await Transaksi.findAll({ where });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Transaksi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    if (req.user.role === 'KASIR') return deny(res);
    if (req.user.role === 'CUSTOMER') {
      const pesanan = await Pesanan.findByPk(data.pesananId);
      if (!pesanan || pesanan.userId !== req.user.id) return deny(res);
    }
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { pesananId, metodeBayar, status, totalBayar, tanggalBayar } = req.body;
    const data = await Transaksi.create({ pesananId, metodeBayar, status, totalBayar, tanggalBayar });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Transaksi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    await data.update(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Transaksi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Transaksi dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
