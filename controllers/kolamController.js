const Kolam = require('../models/kolam');

exports.getAll = async (req, res) => {
  try {
    const data = await Kolam.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { kode, nama, jenisIkan, kapasitas, status } = req.body;
    const data = await Kolam.create({ kode, nama, jenisIkan, kapasitas, status });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    await data.update(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Kolam dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
