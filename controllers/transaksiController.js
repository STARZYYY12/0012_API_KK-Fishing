const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Transaksi = require('../models/transaksi');
const Pesanan = require('../models/pesanan');
const Booking = require('../models/booking');
const Kolam = require('../models/kolam');
const { hapusFileBukti, UPLOAD_DIR } = require('../middleware/upload');

const METODE = ['TUNAI', 'TRANSFER'];
const STATUS = ['BELUM_LUNAS', 'LUNAS'];
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });
const isKasir = (req) => req.user && req.user.role === 'KASIR';
const kodeTransaksi = (id) => 'TRX' + String(id).padStart(3, '0');

// Metode pembayaran untuk pelunasan: wajib TUNAI/TRANSFER.
const data_metode = (body) => {
  const mentah = body.metodeBayar !== undefined ? body.metodeBayar : body.metode_bayar;
  if (mentah === undefined || mentah === null || mentah === '') {
    return { galat: 'metodeBayar wajib diisi (TUNAI atau TRANSFER) saat menandai LUNAS' };
  }
  const metode = String(mentah).toUpperCase();
  if (!METODE.includes(metode)) return { galat: 'metodeBayar harus TUNAI atau TRANSFER' };
  return { metode };
};

// Batas hari untuk filter dibayar_pada (zona waktu aplikasi: Asia/Jakarta = +07:00).
const awalHari = (tgl) => new Date(`${tgl}T00:00:00+07:00`);
const akhirHari = (tgl) => new Date(`${tgl}T23:59:59.999+07:00`);

// GET /api/transaksi?status=&metodeBayar=&dari=&sampai=&pesananId=&bookingId=
// Hanya ADMIN (KASIR & CUSTOMER 403).
exports.getAll = async (req, res) => {
  try {
    if (!isKasir(req)) return deny(res);
    const where = {};
    const { status, metodeBayar, dari, sampai, pesananId, bookingId } = req.query;

    if (status !== undefined) {
      if (!STATUS.includes(status)) return res.status(400).json({ success: false, message: 'status harus BELUM_LUNAS atau LUNAS' });
      where.status = status;
    }
    if (metodeBayar !== undefined) {
      if (!METODE.includes(metodeBayar)) return res.status(400).json({ success: false, message: 'metodeBayar harus TUNAI atau TRANSFER' });
      where.metodeBayar = metodeBayar;
    }
    if (pesananId !== undefined) where.pesananId = Number(pesananId);
    if (bookingId !== undefined) where.bookingId = Number(bookingId);
    if (dari !== undefined || sampai !== undefined) {
      if ((dari && !POLA_TANGGAL.test(dari)) || (sampai && !POLA_TANGGAL.test(sampai))) {
        return res.status(400).json({ success: false, message: 'Format tanggal filter harus YYYY-MM-DD' });
      }
      where.dibayarPada = {};
      if (dari) where.dibayarPada[Op.gte] = awalHari(dari);
      if (sampai) where.dibayarPada[Op.lte] = akhirHari(sampai);
    }

    const data = await Transaksi.findAll({ where, order: [['id', 'DESC']] });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/transaksiController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    if (!isKasir(req)) return deny(res);
    const data = await Transaksi.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/transaksiController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/transaksi  { pesananId? , bookingId? , metodeBayar }
// Total TIDAK diterima dari klien: dihitung server dari pesanan/booking terkait.
exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  let selesai = false;
  try {
    if (!isKasir(req)) {
      await t.rollback();
      selesai = true;
      return deny(res);
    }

    const { pesananId, bookingId, metodeBayar } = req.body;
    if (req.body.totalBayar !== undefined || req.body.total_bayar !== undefined || req.body.total !== undefined) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'totalBayar tidak boleh dikirim klien; total dihitung server' });
    }
    if (!METODE.includes(metodeBayar)) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'metodeBayar harus TUNAI atau TRANSFER' });
    }

    const adaPesanan = pesananId !== undefined && pesananId !== null && pesananId !== '';
    const adaBooking = bookingId !== undefined && bookingId !== null && bookingId !== '';
    if (adaPesanan === adaBooking) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: 'Isi tepat salah satu: pesananId atau bookingId' });
    }

    let totalBayar;
    let beratKg = null;
    if (adaPesanan) {
      await sequelize.query('SELECT id FROM pesanan WHERE id = :id FOR UPDATE', {
        replacements: { id: Number(pesananId) }, transaction: t,
      });
      const pesanan = await Pesanan.findByPk(pesananId, { transaction: t });
      if (!pesanan) {
        await t.rollback(); selesai = true;
        return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
      }
      if (pesanan.status === 'DIBATALKAN') {
        await t.rollback(); selesai = true;
        return res.status(400).json({ success: false, message: 'Pesanan sudah dibatalkan' });
      }
      const sudahAda = await Transaksi.findOne({ where: { pesananId: pesanan.id }, transaction: t });
      if (sudahAda) {
        await t.rollback(); selesai = true;
        return res.status(400).json({ success: false, message: 'Pesanan ini sudah punya transaksi' });
      }
      // Pesanan kantin tidak memakai berat timbangan.
      if (req.body.beratKg !== undefined || req.body.berat_kg !== undefined) {
        await t.rollback(); selesai = true;
        return res.status(400).json({ success: false, message: 'beratKg hanya untuk transaksi booking kolam kiloan' });
      }
      totalBayar = pesanan.totalHarga;
    } else {
      await sequelize.query('SELECT id FROM bookings WHERE id = :id FOR UPDATE', {
        replacements: { id: Number(bookingId) }, transaction: t,
      });
      const booking = await Booking.findByPk(bookingId, { transaction: t });
      if (!booking) {
        await t.rollback(); selesai = true;
        return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
      }
      if (booking.status === 'DIBATALKAN') {
        await t.rollback(); selesai = true;
        return res.status(400).json({ success: false, message: 'Booking sudah dibatalkan' });
      }
      // Kolam SESI: pembayaran = total_harga booking. Kolam KILOAN: sewa 0, dihitung
      // dari berat timbangan x harga per kg — SEMUA dihitung server.
      const kolamBooking = await Kolam.findByPk(booking.kolamId, { transaction: t });
      const kiloan = Boolean(kolamBooking && kolamBooking.sistem === 'KILOAN');
      const beratKirim = req.body.beratKg !== undefined ? req.body.beratKg : req.body.berat_kg;
      const beratDiisi = !(beratKirim === undefined || beratKirim === null || beratKirim === '');

      if (kiloan) {
        if (!beratDiisi) {
          await t.rollback(); selesai = true;
          return res.status(400).json({ success: false, message: 'beratKg wajib diisi untuk transaksi booking kolam kiloan' });
        }
        const berat = Number(beratKirim);
        if (!Number.isFinite(berat) || berat <= 0) {
          await t.rollback(); selesai = true;
          return res.status(400).json({ success: false, message: 'beratKg harus angka lebih besar dari 0' });
        }
        if (!(Number(kolamBooking.harga) > 0)) {
          await t.rollback(); selesai = true;
          return res.status(400).json({ success: false, message: 'Tarif per kg kolam belum diset admin' });
        }
        // Simpan 2 desimal; total = berat x harga per kg.
        beratKg = Math.round(berat * 100) / 100;
        totalBayar = Math.round(beratKg * Number(kolamBooking.harga) * 100) / 100;
      } else {
        if (beratDiisi) {
          await t.rollback(); selesai = true;
          return res.status(400).json({ success: false, message: 'beratKg hanya untuk transaksi booking kolam kiloan' });
        }
        if (Number(booking.totalHarga) <= 0) {
          await t.rollback(); selesai = true;
          return res.status(400).json({ success: false, message: 'Booking belum punya total harga (tarif kolam belum diset)' });
        }
        totalBayar = booking.totalHarga;
      }
      const sudahAda = await Transaksi.findOne({ where: { bookingId: booking.id }, transaction: t });
      if (sudahAda) {
        await t.rollback(); selesai = true;
        return res.status(400).json({ success: false, message: 'Booking ini sudah punya transaksi' });
      }
    }

    const transaksi = await Transaksi.create({
      pesananId: adaPesanan ? Number(pesananId) : null,
      bookingId: adaBooking ? Number(bookingId) : null,
      metodeBayar,
      status: 'BELUM_LUNAS',
      totalBayar,
      beratKg,
      dicatatOleh: req.user.id,
    }, { transaction: t });

    // Kode mengikuti id (TRX001, TRX002, ...) sehingga tidak perlu hitung manual/race.
    transaksi.kode = kodeTransaksi(transaksi.id);
    await transaksi.save({ transaction: t });

    await t.commit();
    selesai = true;
    return res.status(201).json({ success: true, data: transaksi });
  } catch (err) {
    if (!selesai) await t.rollback().catch(() => {});
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'Pesanan/booking ini sudah punya transaksi' });
    }
    // CHECK/trigger database (berat_kg wajib positif, hanya untuk booking kiloan) -> 400.
    if (err.name === 'SequelizeDatabaseError' && err.parent && err.parent.code === '23514') {
      return res.status(400).json({ success: false, message: err.parent.message || 'Data transaksi tidak valid' });
    }
    console.error('[transaksi.create]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/transaksi/:id/status  { status: 'LUNAS' | 'BELUM_LUNAS' }
// dibayar_pada diisi otomatis saat LUNAS dan dikosongkan lagi bila lunasnya dibatalkan.
exports.updateStatus = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    if (!isKasir(req)) {
      await t.rollback();
      return deny(res);
    }
    const { status } = req.body;
    if (!STATUS.includes(status)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'status harus BELUM_LUNAS atau LUNAS' });
    }
    // Kasir menerima uang: saat menandai LUNAS, metode pembayaran wajib dikirim.
    let metode = data_metode(req.body);
    if (status === 'LUNAS' && metode.galat) {
      await t.rollback();
      return res.status(400).json({ success: false, message: metode.galat });
    }
    const data = await Transaksi.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!data) {
      await t.rollback();
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    // Status tidak boleh mundur: LUNAS -> BELUM_LUNAS ditolak (jejak pembayaran dijaga).
    if (data.status === 'LUNAS' && status === 'BELUM_LUNAS') {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: 'Transaksi yang sudah LUNAS tidak bisa dikembalikan ke BELUM_LUNAS',
      });
    }
    await data.update({
      status,
      metodeBayar: status === 'LUNAS' ? metode.metode : data.metodeBayar,
      dibayarPada: status === 'LUNAS' ? new Date() : null,
    }, { transaction: t });
    await t.commit();
    return res.json({ success: true, data });
  } catch (err) {
    await t.rollback().catch(() => {});
    console.error('[controllers/transaksiController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/transaksi/:id/bukti  (multipart, field "bukti", JPEG/PNG maks 2 MB)
// Opsional, hanya untuk transaksi TRANSFER, hanya admin.
exports.uploadBukti = async (req, res) => {
  try {
    if (!isKasir(req)) {
      if (req.file) hapusFileBukti(req.file.path);
      return deny(res);
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'File bukti wajib diunggah (field "bukti")' });

    const data = await Transaksi.findByPk(req.params.id);
    if (!data) {
      hapusFileBukti(req.file.path);
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    if (data.metodeBayar !== 'TRANSFER') {
      hapusFileBukti(req.file.path);
      return res.status(400).json({ success: false, message: 'Bukti bayar hanya untuk transaksi TRANSFER' });
    }
    if (data.buktiBayar) hapusFileBukti(data.buktiBayar);

    const relatif = path.posix.join('uploads', 'transaksi', req.file.filename);
    await data.update({ buktiBayar: relatif });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    if (req.file) hapusFileBukti(req.file.path);
    console.error('[controllers/transaksiController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/transaksi/:id/bukti — admin lihat file bukti (tidak dibuka sebagai static publik).
exports.getBukti = async (req, res) => {
  try {
    if (!isKasir(req)) return deny(res);
    const data = await Transaksi.findByPk(req.params.id);
    if (!data || !data.buktiBayar) return res.status(404).json({ success: false, message: 'Bukti bayar tidak ada' });
    const file = path.join(UPLOAD_DIR, path.basename(data.buktiBayar));
    if (!fs.existsSync(file)) return res.status(404).json({ success: false, message: 'File bukti tidak ditemukan di penyimpanan' });
    return res.sendFile(file);
  } catch (err) {
    console.error('[controllers/transaksiController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
