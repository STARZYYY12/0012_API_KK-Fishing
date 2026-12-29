const Kolam = require('../models/kolam');
const { Op } = require('sequelize');

exports.getAll = async (req, res) => {
  try {
    // REQ-KOL-5: pencarian nama/jenis ikan + filter status.
    const { search, status } = req.query;
    const where = {};
    const kata = typeof search === 'string' ? search.trim() : '';
    if (kata) {
      where[Op.or] = [
        { nama: { [Op.iLike]: '%' + kata + '%' } },
        { jenisIkan: { [Op.iLike]: '%' + kata + '%' } },
      ];
    }
    if (status !== undefined) {
      if (!STATUS_VALID.includes(status)) {
        return res.status(400).json({ success: false, message: 'status harus salah satu dari: ' + STATUS_VALID.join(', ') });
      }
      where.status = status;
    }
    const data = await Kolam.findAll({ where, order: [['id', 'ASC']] });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/kolamController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/kolamController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// Field yang boleh ditulis admin (menghindari atribut asing dari body).
// Detail yang dikelola admin: jenis pemancingan, jumlah lapak (kapasitas),
// tarif per jam (harga), dan durasi standar per sesi (durasiJam).
const FIELD_KOLAM = ['kode', 'nama', 'jenisIkan', 'kapasitas', 'harga', 'durasiJam', 'sistem', 'jamBuka', 'jamTutup', 'status'];
const STATUS_VALID = ['TERSEDIA', 'PENGGUNAAN', 'TERPAKAI'];
const SISTEM_VALID = ['SESI', 'KILOAN'];
const POLA_JAM = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const detikJam = (j) => {
  const m = POLA_JAM.exec(String(j));
  if (!m) return null;
  const bagian = String(j).split(':');
  return Number(bagian[0]) * 3600 + Number(bagian[1]) * 60 + (bagian[2] ? Number(bagian[2]) : 0);
};
const ambilField = (body) =>
  FIELD_KOLAM.reduce((acc, f) => {
    if (body[f] !== undefined) acc[f] = body[f];
    return acc;
  }, {});

const validasi = (payload, { buat, lama = null }) => {
  if (buat || payload.nama !== undefined) {
    if (typeof payload.nama !== 'string' || payload.nama.trim() === '') return 'nama kolam wajib diisi';
    if (payload.nama.length > 100) return 'nama kolam maksimal 100 karakter';
  }
  if (payload.kode !== undefined && payload.kode !== null && String(payload.kode).length > 10) {
    return 'kode kolam maksimal 10 karakter';
  }
  if (payload.jenisIkan !== undefined && payload.jenisIkan !== null
      && String(payload.jenisIkan).length > 50) {
    return 'jenis pemancingan maksimal 50 karakter';
  }
  if (payload.kapasitas !== undefined) {
    const lapak = Number(payload.kapasitas);
    if (!Number.isInteger(lapak) || lapak < 0 || lapak > 10000) {
      return 'jumlah lapak harus bilangan bulat 0-10000';
    }
  }
  if (payload.harga !== undefined) {
    const harga = Number(payload.harga);
    if (Number.isNaN(harga) || harga < 0) return 'harga tidak boleh negatif';
  }
  if (payload.durasiJam !== undefined) {
    const durasi = Number(payload.durasiJam);
    if (!Number.isInteger(durasi) || durasi < 1 || durasi > 24) {
      return 'durasi per sesi harus bilangan bulat 1-24 jam';
    }
  }
  if (payload.status !== undefined && !STATUS_VALID.includes(payload.status)) {
    return `status harus salah satu dari: ${STATUS_VALID.join(', ')}`;
  }
  if (payload.sistem !== undefined && !SISTEM_VALID.includes(payload.sistem)) {
    return `sistem harus ${SISTEM_VALID.join(' atau ')}`;
  }

  // Jam operasional: wajib hanya untuk KILOAN, harus kosong untuk SESI.
  const sistemAkhir = payload.sistem !== undefined ? payload.sistem : (lama ? lama.sistem : 'SESI');
  const bukaAkhir = payload.jamBuka !== undefined ? payload.jamBuka : (lama ? lama.jamBuka : null);
  const tutupAkhir = payload.jamTutup !== undefined ? payload.jamTutup : (lama ? lama.jamTutup : null);
  const adaBuka = bukaAkhir !== null && bukaAkhir !== undefined && bukaAkhir !== '';
  const adaTutup = tutupAkhir !== null && tutupAkhir !== undefined && tutupAkhir !== '';

  if (sistemAkhir === 'KILOAN') {
    if (!adaBuka || !adaTutup) return 'kolam KILOAN wajib punya jamBuka dan jamTutup';
    const b = detikJam(bukaAkhir);
    const t = detikJam(tutupAkhir);
    if (b === null) return 'jamBuka harus format HH:MM';
    if (t === null) return 'jamTutup harus format HH:MM';
    if (b >= t) return 'jamBuka harus lebih kecil dari jamTutup';
  } else {
    // SESI: menolak hanya bila admin benar-benar mengirim jam; pindah tipe KILOAN->SESI
    // cukup mengosongkan jam (lihat rapikanJam).
    const kirimJam = (payload.jamBuka !== undefined && payload.jamBuka !== null && payload.jamBuka !== '')
      || (payload.jamTutup !== undefined && payload.jamTutup !== null && payload.jamTutup !== '');
    if (kirimJam) return 'kolam SESI tidak boleh punya jamBuka/jamTutup (jam mengikuti sesi)';
  }
  return null;
};

// Kolam SESI tidak menyimpan jam operasional; kolam KILOAN wajib menyimpannya.
const rapikanJam = (payload, sistemAkhir) => {
  if (sistemAkhir === 'SESI') {
    return { ...payload, jamBuka: null, jamTutup: null };
  }
  return payload;
};

exports.create = async (req, res) => {
  try {
    const payload = ambilField(req.body);
    const salah = validasi(payload, { buat: true, lama: null });
    if (salah) return res.status(400).json({ success: false, message: salah });
    const data = await Kolam.create(rapikanJam(payload, payload.sistem || 'SESI'));
    res.status(201).json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kolam sudah dipakai' });
    }
    if (err.name === 'SequelizeDatabaseError' && err.parent && err.parent.code === '23514') {
      return res.status(400).json({ success: false, message: 'data kolam melanggar aturan jam operasional' });
    }
    console.error('[controllers/kolamController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    const payload = ambilField(req.body);
    const salah = validasi(payload, { buat: false, lama: data });
    if (salah) return res.status(400).json({ success: false, message: salah });
    const sistemAkhir = payload.sistem !== undefined ? payload.sistem : data.sistem;
    await data.update(rapikanJam(payload, sistemAkhir));
    res.json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kolam sudah dipakai' });
    }
    if (err.name === 'SequelizeDatabaseError' && err.parent && err.parent.code === '23514') {
      return res.status(400).json({ success: false, message: 'data kolam melanggar aturan jam operasional' });
    }
    console.error('[controllers/kolamController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    // REQ-KOL-4: kolam yang masih punya booking aktif tidak boleh dihapus.
    const Booking = require('../models/booking');
    const aktif = await Booking.count({
      where: { kolamId: data.id, status: ['PENDING', 'DISETUJUI', 'BERLANGSUNG'] },
    });
    if (aktif > 0) {
      return res.status(409).json({
        success: false,
        message: `Kolam masih punya ${aktif} booking aktif; selesaikan atau batalkan dulu`,
      });
    }
    await data.destroy();
    res.json({ success: true, message: 'Kolam dihapus' });
  } catch (err) {
    console.error('[controllers/kolamController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
