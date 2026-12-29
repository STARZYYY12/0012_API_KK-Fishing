const { Op } = require('sequelize');
const Kolam = require('../models/kolam');
const SesiKolam = require('../models/sesi_kolam');
const Booking = require('../models/booking');
const { parseJam } = require('../utils/bookingTotal');
const { bagianWib, tanggalValid } = require('../utils/waktu');

const STATUS_BATAL = 'DIBATALKAN';

// GET /api/kolam/:id/ketersediaan?tanggal=YYYY-MM-DD
// SESI   -> daftar sesi + jam + jumlah terisi + sisa kuota + bisa/tidak dipesan
// KILOAN -> jam buka/tutup + jumlah terisi + sisa kuota
// Publik (dipakai layar Booking customer).
exports.get = async (req, res) => {
  try {
    const kolam = await Kolam.findByPk(req.params.id);
    if (!kolam) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });

    const wib = bagianWib();
    const tanggal = req.query.tanggal ? String(req.query.tanggal) : wib.tanggal;
    if (!tanggalValid(tanggal)) {
      return res.status(400).json({ success: false, message: 'tanggal harus format YYYY-MM-DD yang valid' });
    }
    const hariIni = tanggal === wib.tanggal;
    const tanggalLewat = tanggal < wib.tanggal;

    if (kolam.sistem === 'KILOAN') {
      const tutup = parseJam(kolam.jamTutup);
      const sudahTutup = tanggalLewat || (hariIni && tutup !== null && wib.detik >= tutup);
      const terisi = await Booking.count({
        where: { kolamId: kolam.id, tanggal, status: { [Op.ne]: STATUS_BATAL } },
      });
      const kuota = Number(kolam.kapasitas) || 0;
      return res.json({
        success: true,
        data: {
          kolamId: kolam.id,
          nama: kolam.nama,
          tipe: 'KILOAN',
          tanggal,
          jamBuka: kolam.jamBuka,
          jamTutup: kolam.jamTutup,
          kuota,
          terisi,
          sisaKuota: kuota > 0 ? Math.max(kuota - terisi, 0) : null,
          bisaDipesan: !sudahTutup,
          alasan: sudahTutup ? (tanggalLewat ? 'tanggal sudah lewat' : 'kolam sudah tutup') : null,
        },
      });
    }

    const daftarSesi = await SesiKolam.findAll({
      where: { kolamId: kolam.id },
      order: [['jamMulai', 'ASC']],
    });

    const sesi = [];
    for (const s of daftarSesi) {
      const terisi = await Booking.count({
        where: { sesiId: s.id, tanggal, status: { [Op.ne]: STATUS_BATAL } },
      });
      const kuota = s.kuota === null || s.kuota === undefined
        ? Number(kolam.kapasitas) || 0
        : Number(s.kuota);
      const mulai = parseJam(s.jamMulai);

      let alasan = null;
      if (!s.isAktif) alasan = 'sesi nonaktif';
      else if (tanggalLewat) alasan = 'tanggal sudah lewat';
      else if (hariIni && mulai !== null && wib.detik >= mulai) alasan = 'sesi sudah dimulai';
      else if (kuota > 0 && terisi >= kuota) alasan = 'kuota penuh';

      sesi.push({
        id: s.id,
        nama: s.nama,
        jamMulai: s.jamMulai,
        jamSelesai: s.jamSelesai,
        isAktif: s.isAktif,
        kuota,
        terisi,
        sisaKuota: kuota > 0 ? Math.max(kuota - terisi, 0) : null,
        bisaDipesan: alasan === null,
        alasan,
      });
    }

    return res.json({
      success: true,
      data: {
        kolamId: kolam.id,
        nama: kolam.nama,
        tipe: 'SESI',
        tanggal,
        sesi,
      },
    });
  } catch (err) {
    console.error('[controllers/ketersediaanController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
