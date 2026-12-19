const HasilPancing = require('../models/hasil_pancing');

exports.getAll = async (req, res) => {
  try {
    const data = await HasilPancing.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { userId, kolamId, jumlahIkan, bobotTotal, tanggal, catatan } = req.body;
    const data = await HasilPancing.create({ userId, kolamId, jumlahIkan, bobotTotal, tanggal, catatan });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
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
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Hasil pancing dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
