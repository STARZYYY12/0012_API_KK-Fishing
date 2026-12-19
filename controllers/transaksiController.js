const Transaksi = require('../models/transaksi');

exports.getAll = async (req, res) => {
  try {
    const data = await Transaksi.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Transaksi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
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
