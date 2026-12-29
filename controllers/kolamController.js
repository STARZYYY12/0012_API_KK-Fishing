const Kolam = require('../models/kolam');

exports.getAll = async (req, res) => {
  try {
    const data = await Kolam.findAll();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Field yang boleh ditulis admin (menghindari atribut asing dari body).
// Detail yang dikelola admin: jenis pemancingan, jumlah lapak (kapasitas),
// tarif per jam (harga), dan durasi standar per sesi (durasiJam).
const FIELD_KOLAM = ['kode', 'nama', 'jenisIkan', 'kapasitas', 'harga', 'durasiJam', 'sistem', 'status'];
const STATUS_VALID = ['TERSEDIA', 'PENGGUNAAN', 'TERPAKAI'];
const SISTEM_VALID = ['SESI', 'KILOAN'];
const ambilField = (body) =>
  FIELD_KOLAM.reduce((acc, f) => {
    if (body[f] !== undefined) acc[f] = body[f];
    return acc;
  }, {});

const validasi = (payload, { buat }) => {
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
  return null;
};

exports.create = async (req, res) => {
  try {
    const payload = ambilField(req.body);
    const salah = validasi(payload, { buat: true });
    if (salah) return res.status(400).json({ success: false, message: salah });
    const data = await Kolam.create(payload);
    res.status(201).json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kolam sudah dipakai' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    const payload = ambilField(req.body);
    const salah = validasi(payload, { buat: false });
    if (salah) return res.status(400).json({ success: false, message: salah });
    await data.update(payload);
    res.json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ success: false, message: 'kode kolam sudah dipakai' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.delete = async (req, res) => {
  try {
    const data = await Kolam.findByPk(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Kolam tidak ditemukan' });
    await data.destroy();
    res.json({ success: true, message: 'Kolam dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
