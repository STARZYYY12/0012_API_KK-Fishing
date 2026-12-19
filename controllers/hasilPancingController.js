const HasilPancing = require('../models/hasil_pancing');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });
const adminOnly = (req, res) => req.user.role === 'ADMIN';

// Keputusan proyek: hasil pancing hanya untuk Admin (customer & kasir tidak diizinkan).
exports.getAll = async (req, res) => {
  try {
    if (!adminOnly(req, res)) return deny(res);
    const data = await HasilPancing.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    if (!adminOnly(req, res)) return deny(res);
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    if (!adminOnly(req, res)) return deny(res);
    const { kolamId, jumlahIkan, bobotTotal, tanggal, catatan } = req.body;
    const data = await HasilPancing.create({
      userId: req.user.id,
      kolamId,
      jumlahIkan,
      bobotTotal,
      tanggal,
      catatan,
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    if (!adminOnly(req, res)) return deny(res);
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    await data.update(req.body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    if (!adminOnly(req, res)) return deny(res);
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Hasil pancing dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
