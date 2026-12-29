const Kategori = require('../models/kategori');
const ProdukKantin = require('../models/produk_kantin');
const { Op } = require('sequelize');

exports.getAll = async (req, res) => {
  try {
    // ?search= mencari nama kategori (REQ-MENU-1: CRUDS termasuk Search).
    const kata = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const where = kata ? { nama: { [Op.iLike]: '%' + kata + '%' } } : {};
    const data = await Kategori.findAll({ where, order: [['id', 'ASC']] });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/kategoriController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/kategoriController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.create = async (req, res) => {
  try {
    const { kode } = req.body;
    const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
    if (!nama) return res.status(400).json({ success: false, message: 'nama kategori wajib diisi' });
    const data = await Kategori.create({ kode, nama });
    res.status(201).json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kategori sudah dipakai' });
    }
    console.error('[controllers/kategoriController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    const payload = {};
    if (req.body.kode !== undefined) payload.kode = req.body.kode;
    if (req.body.nama !== undefined) {
      const nama = typeof req.body.nama === 'string' ? req.body.nama.trim() : '';
      if (!nama) return res.status(400).json({ success: false, message: 'nama kategori wajib diisi' });
      payload.nama = nama;
    }
    await data.update(payload);
    res.json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kategori sudah dipakai' });
    }
    console.error('[controllers/kategoriController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    // REQ-MENU-1: kategori yang masih dipakai produk tidak boleh dihapus.
    const dipakai = await ProdukKantin.count({ where: { kategoriId: data.id } });
    if (dipakai > 0) {
      return res.status(409).json({
        success: false,
        message: `Kategori masih dipakai ${dipakai} produk; pindahkan atau hapus produknya dulu`,
      });
    }
    await data.destroy();
    res.json({ success: true, message: 'Kategori dihapus' });
  } catch (err) {
    console.error('[controllers/kategoriController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
