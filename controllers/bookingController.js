const Booking = require('../models/booking');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const { Op } = require('sequelize');
const { parseJam, hitungTotalSewa } = require('../utils/bookingTotal');

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

// detik sejak 00:00 -> "HH:MM:00" (format yang diterima kolom TIME)
const keJam = (detik) => {
  const j = Math.floor(detik / 3600);
  const m = Math.floor((detik % 3600) / 60);
  return `${String(j).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
};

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
    const { kolamId, tanggal } = req.body;
    const sesiId = req.body.sesiId !== undefined ? req.body.sesiId : req.body.sesi_id;
    let jamMulai = req.body.jamMulai;
    let jamSelesai = req.body.jamSelesai;

    if (!kolamId || !tanggal) {
      return res.status(400).json({ success: false, message: 'kolamId dan tanggal wajib diisi' });
    }
    if (!POLA_TANGGAL.test(String(tanggal))) {
      return res.status(400).json({ success: false, message: 'Format tanggal harus YYYY-MM-DD' });
    }

    const kolam = await Kolam.findByPk(kolamId);
    if (!kolam) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    if (Number(kolam.harga) <= 0) {
      return res.status(400).json({ success: false, message: 'Tarif kolam belum diset admin (kolam.harga)' });
    }

    let sesi = null;
    let totalHarga;

    if (kolam.sistem === 'KILOAN') {
      // Kolam buka terus (sistem kiloan): pembayaran dihitung per kg saat timbang di kasir,
      // jadi total sewa booking = 0. Sesi tidak dipakai.
      if (!jamMulai) {
        return res.status(400).json({ success: false, message: 'jamMulai wajib diisi untuk kolam buka terus' });
      }
      const mulai = parseJam(jamMulai);
      if (mulai === null) {
        return res.status(400).json({ success: false, message: 'Format jam harus HH:MM atau HH:MM:SS' });
      }
      if (jamSelesai === undefined || jamSelesai === null || jamSelesai === '') {
        // Slot 1 jam sebagai perkiraan durasi mancing; maksimal 23:59.
        const selesai = Math.min(mulai + 3600, 23 * 3600 + 59 * 60);
        if (selesai <= mulai) {
          return res.status(400).json({ success: false, message: 'jamMulai terlalu malam; isi jamSelesai manual' });
        }
        jamSelesai = keJam(selesai);
      } else if (parseJam(jamSelesai) === null) {
        return res.status(400).json({ success: false, message: 'Format jam harus HH:MM atau HH:MM:SS' });
      } else if (parseJam(jamSelesai) <= mulai) {
        return res.status(400).json({ success: false, message: 'jamSelesai harus lebih besar dari jamMulai' });
      }
      totalHarga = 0;
    } else {
      // Kolam sistem SESI: kalau admin sudah mengatur jadwal, customer WAJIB pilih sesi.
      const jumlahSesiAktif = await SesiKolam.count({ where: { kolamId, isAktif: true } });

      if (sesiId !== undefined && sesiId !== null && sesiId !== '') {
        // Sesi yang dikirim harus milik kolam ini (mencegah sesi kolam lain dipakai).
        sesi = await SesiKolam.findOne({ where: { id: sesiId, kolamId } });
        if (!sesi) {
          return res.status(400).json({ success: false, message: 'Sesi tidak ditemukan untuk kolam ini' });
        }
        if (!sesi.isAktif) {
          return res.status(400).json({ success: false, message: 'Sesi sedang tidak aktif' });
        }
        // Jam booking diambil dari sesi (admin yang menentukan), bukan dari klien.
        jamMulai = sesi.jamMulai;
        jamSelesai = sesi.jamSelesai;

        const dobel = await Booking.findOne({
          where: { sesiId: sesi.id, tanggal, userId: req.user.id, status: { [Op.ne]: 'DIBATALKAN' } },
        });
        if (dobel) {
          return res.status(400).json({ success: false, message: 'Kamu sudah punya booking di sesi ini pada tanggal tersebut' });
        }
      } else if (jumlahSesiAktif > 0) {
        return res.status(400).json({ success: false, message: 'sesiId wajib dipilih (kolam ini memakai jadwal sesi)' });
      } else {
        // Kolam lama yang belum punya jadwal sesi: tetap boleh isi jam manual.
        if (!jamMulai || !jamSelesai) {
          return res.status(400).json({ success: false, message: 'jamMulai dan jamSelesai wajib diisi' });
        }
        if (parseJam(jamMulai) === null || parseJam(jamSelesai) === null) {
          return res.status(400).json({ success: false, message: 'Format jam harus HH:MM atau HH:MM:SS' });
        }
      }

      // Total dihitung SERVER dari tarif kolam x durasi; klien tidak boleh mengirim total.
      totalHarga = hitungTotalSewa(kolam.harga, jamMulai, jamSelesai);
      if (totalHarga === null) {
        return res.status(400).json({ success: false, message: 'jamSelesai harus lebih besar dari jamMulai' });
      }
    }

    // Identitas dari token, bukan body (REQ-RBAC-4)
    const data = await Booking.create({
      userId: req.user.id,
      kolamId,
      tanggal,
      sesiId: sesi ? sesi.id : null,
      jamMulai,
      jamSelesai,
      totalHarga,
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
    // Status booking hanya diubah admin (route juga membatasi ke ADMIN).
    if (req.user.role !== 'ADMIN') return deny(res);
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
