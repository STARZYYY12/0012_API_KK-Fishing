const Booking = require('../models/booking');

exports.getAll = async (req, res) => {
  try {
    const data = await Booking.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { userId, kolamId, tanggal, jamMulai, jamSelesai } = req.body;
    const data = await Booking.create({ userId, kolamId, tanggal, jamMulai, jamSelesai });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    await data.update({ status: req.body.status });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.cancel = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    await data.update({ status: 'DIBATALKAN' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
