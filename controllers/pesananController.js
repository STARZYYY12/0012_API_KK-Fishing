const { Op } = require('sequelize');
const Pesanan = require('../models/pesanan');
const DetailPesanan = require('../models/detail_pesanan');
const KeranjangBelanja = require('../models/keranjang_belanja');
const ProdukKantin = require('../models/produk_kantin');

exports.getAll = async (req, res) => {
  try {
    const data = await Pesanan.findAll();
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
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Buat pesanan dari keranjang belanja (customer)
exports.createFromCart = async (req, res) => {
  try {
    const { userId, bookingId, kolamId, itemIds } = req.body;
    if (!bookingId || !kolamId || !userId) {
      return res.status(400).json({ success: false, message: 'userId, bookingId, dan kolamId wajib diisi' });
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
    await data.update({ status: req.body.status });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
