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

// Field yang boleh ditulis admin (menghindari atribut asing dari body).
const FIELD_KOLAM = ['kode', 'nama', 'jenisIkan', 'kapasitas', 'harga', 'status'];
const ambilField = (body) =>
  FIELD_KOLAM.reduce((acc, f) => {
    if (body[f] !== undefined) acc[f] = body[f];
    return acc;
  }, {});

exports.create = async (req, res) => {
  try {
    const payload = ambilField(req.body);
    if (payload.harga !== undefined && Number(payload.harga) < 0) {
      return res.status(400).json({ success: false, message: 'harga tidak boleh negatif' });
    }
    const data = await Kolam.create(payload);
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    const payload = ambilField(req.body);
    if (payload.harga !== undefined && Number(payload.harga) < 0) {
      return res.status(400).json({ success: false, message: 'harga tidak boleh negatif' });
    }
    await data.update(payload);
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
