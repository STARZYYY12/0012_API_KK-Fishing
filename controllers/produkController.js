const ProdukKantin = require('../models/produk_kantin');

exports.getAll = async (req, res) => {
  try {
    const data = await ProdukKantin.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { kode, nama, kategoriId, harga, stok, fotoUrl, isAktif } = req.body;
    const data = await ProdukKantin.create({ kode, nama, kategoriId, harga, stok, fotoUrl, isAktif });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    await data.update(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await ProdukKantin.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Produk dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
