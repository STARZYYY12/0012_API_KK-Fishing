const Kategori = require('../models/kategori');

exports.getAll = async (req, res) => {
  try {
    const data = await Kategori.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { kode, nama } = req.body;
    const data = await Kategori.create({ kode, nama });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    await data.update(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Kategori.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Kategori dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
