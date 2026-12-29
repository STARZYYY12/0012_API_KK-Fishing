const Booking = require('../models/booking');
const Kolam = require('../models/kolam');
const User = require('../models/user');
const SesiKolam = require('../models/sesi_kolam');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { parseJam } = require('../utils/bookingTotal');
const { bagianWib, tanggalValid } = require('../utils/waktu');
const { catatTransaksiUntuk, bacaMetode, bacaBerat } = require('../utils/transaksiOtomatis');

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });

exports.getAll = async (req, res) => {
  try {
    // SRS 4.3: booking = Customer(miliknya), Admin(semua).
    // Filter: ?search= (kode / nama customer / nama kolam), ?status=, ?tanggal=YYYY-MM-DD
    const where = req.user.role === 'CUSTOMER' ? { userId: req.user.id } : {};

    if (req.query.status !== undefined) {
      const daftar = ['PENDING', 'DISETUJUI', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'];
      if (!daftar.includes(req.query.status)) {
        return res.status(400).json({ success: false, message: 'status harus salah satu: ' + daftar.join(', ') });
      }
      where.status = req.query.status;
    }
    if (req.query.tanggal !== undefined) {
      if (!tanggalValid(req.query.tanggal)) {
        return res.status(400).json({ success: false, message: 'Format tanggal harus YYYY-MM-DD' });
      }
      where.tanggal = req.query.tanggal;
    }

    const kata = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (kata) {
      const pola = '%' + kata + '%';
      const kolamCocok = await Kolam.findAll({
        where: { nama: { [Op.iLike]: pola } },
        attributes: ['id'],
      });
      const atau = [{ kode: { [Op.iLike]: pola } }];
      if (kolamCocok.length) atau.push({ kolamId: { [Op.in]: kolamCocok.map((k) => k.id) } });
      // Nama customer hanya dicari oleh ADMIN; customer tetap terkunci pada userId-nya.
      if (req.user.role !== 'CUSTOMER') {
        const userCocok = await User.findAll({
          where: { name: { [Op.iLike]: pola } },
          attributes: ['id'],
        });
        if (userCocok.length) atau.push({ userId: { [Op.in]: userCocok.map((u) => u.id) } });
      }
      where[Op.or] = atau;
    }

    const data = await Booking.findAll({ where, order: [['id', 'DESC']] });

    // Tambahkan nama kolam, nama sesi, & customer supaya daftar bisa dibaca tanpa request lain.
    const kolamIds = [...new Set(data.map((b) => b.kolamId))];
    const userIds = [...new Set(data.map((b) => b.userId))];
    const sesiIds = [...new Set(data.map((b) => b.sesiId).filter((id) => id !== null && id !== undefined))];
    const kolams = kolamIds.length ? await Kolam.findAll({ where: { id: { [Op.in]: kolamIds } } }) : [];
    const users = userIds.length
      ? await User.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'name', 'email'] })
      : [];
    const sesiList = sesiIds.length
      ? await SesiKolam.findAll({ where: { id: { [Op.in]: sesiIds } }, attributes: ['id', 'nama'] })
      : [];
    const petaKolam = new Map(kolams.map((k) => [k.id, k]));
    const petaUser = new Map(users.map((u) => [u.id, u]));
    const petaSesi = new Map(sesiList.map((s) => [s.id, s.nama]));

    const hasil = data.map((b) => {
      const json = b.toJSON();
      const kolam = petaKolam.get(b.kolamId);
      const pemilik = petaUser.get(b.userId);
      json.kolamNama = kolam ? kolam.nama : null;
      json.kolamSistem = kolam ? kolam.sistem : null;
      json.customerNama = pemilik ? pemilik.name : null;
      json.sesiNama = b.sesiId ? (petaSesi.get(b.sesiId) || null) : null;
      return json;
    });
    res.json({ success: true, data: hasil });
  } catch (err) {
    console.error('[controllers/bookingController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Booking.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    if (req.user.role === 'CUSTOMER' && data.userId !== req.user.id) return deny(res);
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/bookingController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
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
    if (!tanggalValid(String(tanggal))) {
      return res.status(400).json({ success: false, message: 'Format tanggal harus YYYY-MM-DD' });
    }

    const kolam = await Kolam.findByPk(kolamId);
    if (!kolam) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    if (Number(kolam.harga) <= 0) {
      return res.status(400).json({ success: false, message: 'Tarif kolam belum diset admin (kolam.harga)' });
    }

    // Semua aturan waktu memakai zona Asia/Jakarta (WIB) dan bisa dikontrol di tes.
    const wib = bagianWib();
    const tanggalTeks = String(tanggal);
    if (tanggalTeks < wib.tanggal) {
      return res.status(400).json({ success: false, message: 'Tidak bisa booking untuk tanggal yang sudah lewat (WIB)' });
    }
    const jamHariIni = tanggalTeks === wib.tanggal;

    let sesi = null;
    let totalHarga;

    if (kolam.sistem === 'KILOAN') {
      // KILOAN: buka terus pada jam operasional. Biaya sewa 0 (bayar per kg di kasir),
      // jam_selesai tidak dipakai, tidak ada cek kuota/bentrok.
      const buka = parseJam(kolam.jamBuka);
      const tutup = parseJam(kolam.jamTutup);
      if (buka === null || tutup === null) {
        return res.status(400).json({ success: false, message: 'Jam operasional kolam belum diset admin' });
      }
      if (jamHariIni && wib.detik >= tutup) {
        return res.status(400).json({ success: false, message: 'Kolam sudah tutup untuk hari ini (WIB)' });
      }

      const adaJam = jamMulai !== undefined && jamMulai !== null && String(jamMulai).trim() !== '';
      if (adaJam) {
        const m = parseJam(jamMulai);
        if (m === null) {
          return res.status(400).json({ success: false, message: 'Format jam harus HH:MM atau HH:MM:SS' });
        }
        if (m < buka || m >= tutup) {
          const teksBuka = String(kolam.jamBuka).slice(0, 5);
          const teksTutup = String(kolam.jamTutup).slice(0, 5);
          return res.status(400).json({
            success: false,
            message: `Jam kedatangan harus antara ${teksBuka} dan ${teksTutup} WIB`,
          });
        }
      } else {
        jamMulai = null;
      }
      jamSelesai = null;
      totalHarga = 0;
    } else {
      // SESI: sesi_id wajib; jam booking = snapshot dari sesi (bukan dari klien).
      if (sesiId === undefined || sesiId === null || sesiId === '') {
        return res.status(400).json({ success: false, message: 'sesiId wajib dipilih untuk kolam sistem SESI' });
      }
      sesi = await SesiKolam.findOne({ where: { id: sesiId, kolamId } });
      if (!sesi) {
        return res.status(400).json({ success: false, message: 'Sesi tidak ditemukan untuk kolam ini' });
      }
      if (!sesi.isAktif) {
        return res.status(400).json({ success: false, message: 'Sesi sedang tidak aktif' });
      }

      const mulaiSesi = parseJam(sesi.jamMulai);
      if (jamHariIni && mulaiSesi !== null && wib.detik >= mulaiSesi) {
        return res.status(400).json({ success: false, message: 'Sesi ini sudah dimulai atau lewat untuk hari ini (WIB)' });
      }

      // Kuota: kuota sesi, atau kapasitas kolam bila kuota sesi kosong (0 = tanpa batas).
      const kuota = sesi.kuota === null || sesi.kuota === undefined
        ? Number(kolam.kapasitas)
        : Number(sesi.kuota);
      const terisi = await Booking.count({
        where: { sesiId: sesi.id, tanggal: tanggalTeks, status: { [Op.ne]: 'DIBATALKAN' } },
      });
      if (kuota > 0 && terisi >= kuota) {
        return res.status(400).json({ success: false, message: 'Sesi ini sudah penuh' });
      }

      const dobel = await Booking.findOne({
        where: { sesiId: sesi.id, tanggal: tanggalTeks, userId: req.user.id, status: { [Op.ne]: 'DIBATALKAN' } },
      });
      if (dobel) {
        return res.status(400).json({ success: false, message: 'Kamu sudah punya booking di sesi ini pada tanggal tersebut' });
      }

      jamMulai = sesi.jamMulai;
      jamSelesai = sesi.jamSelesai;
      // Harga SESI = TARIF PER SESI PER PESERTA (bukan per jam), disimpan sebagai snapshot.
      totalHarga = Number(kolam.harga);
    }

    // Identitas dari token, bukan body (REQ-RBAC-4)
    const data = await Booking.create({
      userId: req.user.id,
      kolamId,
      tanggal: tanggalTeks,
      sesiId: sesi ? sesi.id : null,
      jamMulai,
      jamSelesai,
      totalHarga,
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    console.error('[controllers/bookingController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// Alur status booking (SRS REQ-BKG-9): PENDING → DISETUJUI → BERLANGSUNG → SELESAI,
// PENDING/DISETUJUI → DIBATALKAN. Lompatan, mundur, dan status tak dikenal ditolak 400.
const TRANSISI_BOOKING = {
  PENDING: ['DISETUJUI', 'DIBATALKAN'],
  DISETUJUI: ['BERLANGSUNG', 'DIBATALKAN'],
  BERLANGSUNG: ['SELESAI'],
  SELESAI: [],
  DIBATALKAN: [],
};

exports.updateStatus = async (req, res) => {
  const t = await sequelize.transaction();
  let selesai = false;
  try {
    // RBAC versi 3: perubahan status booking (dan penerimaan uang) dilakukan KASIR.
    if (req.user.role !== 'KASIR') {
      await t.rollback();
      selesai = true;
      return deny(res);
    }

    const data = await Booking.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!data) {
      await t.rollback();
      selesai = true;
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan' });
    }

    const statusBaru = req.body.status;
    if (!TRANSISI_BOOKING[statusBaru]) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({
        success: false,
        message: 'status harus salah satu: PENDING, DISETUJUI, BERLANGSUNG, SELESAI, DIBATALKAN',
      });
    }
    const boleh = TRANSISI_BOOKING[data.status] || [];
    if (!boleh.includes(statusBaru)) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({
        success: false,
        message: `Status booking tidak bisa diubah dari ${data.status} ke ${statusBaru}`,
      });
    }

    const kolam = await Kolam.findByPk(data.kolamId, { transaction: t });
    const kiloan = Boolean(kolam && kolam.sistem === 'KILOAN');

    const metode = bacaMetode(req.body);
    if (metode.galat) {
      await t.rollback();
      selesai = true;
      return res.status(400).json({ success: false, message: metode.galat });
    }

    // Transaksi otomatis (pemicu KASIR):
    // - SESI: dibayar di muka saat Mulai (DISETUJUI -> BERLANGSUNG).
    // - KILOAN: saat Selesai (BERLANGSUNG -> SELESAI) memakai berat timbangan.
    let transaksi = null;
    if (statusBaru === 'BERLANGSUNG' && !kiloan) {
      if (Number(data.totalHarga) <= 0) {
        await t.rollback();
        selesai = true;
        return res.status(400).json({ success: false, message: 'Booking belum punya total harga (tarif kolam belum diset)' });
      }
      const hasil = await catatTransaksiUntuk({
        bookingId: data.id,
        total: Number(data.totalHarga),
        metodeBayar: metode.metode,
        kasirId: req.user.id,
        t,
      });
      transaksi = hasil.transaksi;
    }

    if (statusBaru === 'SELESAI') {
      if (kiloan) {
        const berat = bacaBerat(req.body);
        if (berat.galat) {
          await t.rollback();
          selesai = true;
          return res.status(400).json({ success: false, message: 'Untuk kolam kiloan, ' + berat.galat });
        }
        if (berat.berat === null) {
          await t.rollback();
          selesai = true;
          return res.status(400).json({ success: false, message: 'beratKg wajib diisi saat menyelesaikan booking kolam kiloan' });
        }
        if (!(Number(kolam.harga) > 0)) {
          await t.rollback();
          selesai = true;
          return res.status(400).json({ success: false, message: 'Tarif per kg kolam belum diset admin' });
        }
        const hasil = await catatTransaksiUntuk({
          bookingId: data.id,
          total: berat.berat * Number(kolam.harga),
          metodeBayar: metode.metode,
          beratKg: berat.berat,
          kasirId: req.user.id,
          t,
        });
        transaksi = hasil.transaksi;
      } else {
        // Pastikan booking SESI selalu punya transaksi (mis. data lama yang belum dibayar saat Mulai).
        const hasil = await catatTransaksiUntuk({
          bookingId: data.id,
          total: Number(data.totalHarga),
          metodeBayar: metode.metode,
          kasirId: req.user.id,
          t,
        });
        transaksi = hasil.transaksi;
      }
    }

    await data.update({ status: statusBaru }, { transaction: t });
    await t.commit();
    selesai = true;
    return res.json({ success: true, data, transaksi });
  } catch (err) {
    if (!selesai) await t.rollback().catch(() => {});
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'Booking ini sudah punya transaksi' });
    }
    if (err.name === 'SequelizeDatabaseError' && err.parent && err.parent.code === '23514') {
      return res.status(400).json({ success: false, message: err.parent.message || 'Data transaksi tidak valid' });
    }
    console.error('[controllers/bookingController.js]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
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
    } else if (req.user.role === 'KASIR') {
      // RBAC versi 3: Kasir membatalkan booking PENDING atau DISETUJUI (sebelum BERLANGSUNG).
      if (!['PENDING', 'DISETUJUI'].includes(data.status)) {
        return res.status(400).json({ success: false, message: 'Kasir hanya bisa membatalkan booking PENDING atau DISETUJUI (sebelum BERLANGSUNG)' });
      }
    } else {
      return deny(res); // ADMIN hanya memantau (dashboard & laporan)
    }
    await data.update({ status: 'DIBATALKAN' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/bookingController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
