const HasilPancing = require('../models/hasil_pancing');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

exports.getAll = async (req, res) => {
  try {
    // SRS B.4/4.3: hasil pemancingan = Customer(miliknya); Admin boleh lihat semua (oversight); Kasir tidak berhak.
    if (req.user.role === 'KASIR') return deny(res);
    const where = req.user.role === 'CUSTOMER' ? { userId: req.user.id } : {};
    const data = await HasilPancing.findAll({ where });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    if (req.user.role === 'KASIR') return deny(res);
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { kolamId, jumlahIkan, bobotTotal, tanggal, catatan } = req.body;
    // Identitas selalu dari token (REQ-RBAC-4), bukan dari body.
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
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    if (req.user.role === 'KASIR') return deny(res);
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    const { userId, ...payload } = req.body; // jangan izinkan ubah pemilik
    await data.update(payload);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await HasilPancing.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Hasil pancing tidak ditemukan' });
    if (req.user.role === 'KASIR') return deny(res);
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    await data.destroy();
    res.json({ success: true, message: 'Hasil pancing dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
