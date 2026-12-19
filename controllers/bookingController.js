const Booking = require('../models/booking');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

exports.getAll = async (req, res) => {
  try {
    // SRS 4.3: booking = Customer(miliknya), Admin(semua).
    const where = req.user.role === 'CUSTOMER' ? { userId: req.user.id } : {};
    const data = await Booking.findAll({ where });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { kolamId, tanggal, jamMulai, jamSelesai } = req.body;
    // Identitas dari token, bukan body (REQ-RBAC-4)
    const data = await Booking.create({
      userId: req.user.id,
      kolamId,
      tanggal,
      jamMulai,
      jamSelesai,
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    // Status booking diubah admin/kasir (route membatasi)
    if (req.user.role === 'CUSTOMER') return deny(res);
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
    if (req.user.role === 'CUSTOMER') {
      if (data.userId !== req.user.id) return deny(res);
      // Customer: hanya bisa batal saat PENDING
      if (data.status !== 'PENDING') {
        return res.status(400).json({ success: false, message: 'Customer hanya bisa membatalkan booking saat PENDING' });
      }
    } else if (req.user.role === 'ADMIN') {
      // Admin: boleh PENDING atau DISETUJUI (sebelum BERLANGSUNG)
      if (!['PENDING', 'DISETUJUI'].includes(data.status)) {
        return res.status(400).json({ success: false, message: 'Admin hanya bisa membatalkan booking PENDING atau DISETUJUI (sebelum BERLANGSUNG)' });
      }
    } else {
      return deny(res); // KASIR tidak boleh kelola booking
    }
    await data.update({ status: 'DIBATALKAN' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
