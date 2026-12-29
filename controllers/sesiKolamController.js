const SesiKolam = require('../models/sesi_kolam');
const Kolam = require('../models/kolam');
const { parseJam } = require('../utils/bookingTotal');

const STATUS_BAIK = { success: true };
const gagal = (res, code, message) => res.status(code).json({ success: false, message });

// Sesi mancing yang ditentukan ADMIN, mis. "Sesi 1" 14:00-17:00 dan "Sesi 2" 20:00-23:00.
// Sesi berlaku berulang setiap hari untuk kolam tersebut.

const validasiJam = (jamMulai, jamSelesai) => {
  const mulai = parseJam(jamMulai);
  const selesai = parseJam(jamSelesai);
  if (mulai === null) return { error: 'jamMulai harus format HH:MM' };
  if (selesai === null) return { error: 'jamSelesai harus format HH:MM' };
  if (selesai <= mulai) return { error: 'jamSelesai harus lebih besar dari jamMulai' };
  return { mulai, selesai };
};

// Sesi aktif tidak boleh bertumpuk di kolam yang sama.
const bertabrakan = async (kolamId, mulai, selesai, kecualiId) => {
  const daftar = await SesiKolam.findAll({ where: { kolamId, isAktif: true } });
  return daftar.some((s) => {
    if (kecualiId && s.id === kecualiId) return false;
    const m = parseJam(s.jamMulai);
    const sl = parseJam(s.jamSelesai);
    if (m === null || sl === null) return false;
    return mulai < sl && selesai > m;
  });
};

const pastikanKolam = async (req, res) => {
  const kolam = await Kolam.findByPk(req.params.kolamId);
  if (!kolam) {
    gagal(res, 404, 'Kolam tidak ditemukan');
    return null;
  }
  return kolam;
};

// GET /api/kolam/:kolamId/sesi — publik (dipakai layar booking customer).
exports.getAll = async (req, res) => {
  try {
    const kolam = await pastikanKolam(req, res);
    if (!kolam) return undefined;
    const data = await SesiKolam.findAll({
      where: { kolamId: kolam.id },
      order: [['jamMulai', 'ASC']],
    });
    return res.json({ success: true, data });
  } catch (err) {
    return gagal(res, 500, err.message);
  }
};

exports.create = async (req, res) => {
  try {
    const kolam = await pastikanKolam(req, res);
    if (!kolam) return undefined;
    const { nama, jamMulai, jamSelesai, isAktif } = req.body;

    if (typeof nama !== 'string' || nama.trim() === '') return gagal(res, 400, 'nama sesi wajib diisi');
    if (nama.length > 50) return gagal(res, 400, 'nama sesi maksimal 50 karakter');

    const jam = validasiJam(jamMulai, jamSelesai);
    if (jam.error) return gagal(res, 400, jam.error);

    const aktif = isAktif === undefined ? true : Boolean(isAktif);
    // Kuota peserta sesi (opsional; null = pakai kolam.kapasitas).
    const { kuota } = req.body;
    if (kuota !== undefined && kuota !== null) {
      const q = Number(kuota);
      if (!Number.isInteger(q) || q < 1 || q > 10000) return gagal(res, 400, 'kuota harus bilangan bulat 1-10000');
    }
    if (aktif && (await bertabrakan(kolam.id, jam.mulai, jam.selesai, null))) {
      return gagal(res, 400, 'jam sesi bertabrakan dengan sesi lain yang aktif di kolam ini');
    }

    const data = await SesiKolam.create({
      kolamId: kolam.id,
      nama: nama.trim(),
      jamMulai,
      jamSelesai,
      isAktif: aktif,
      kuota: kuota === undefined ? null : kuota,
    });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return gagal(res, 400, 'nama sesi sudah dipakai di kolam ini');
    }
    return gagal(res, 500, err.message);
  }
};

exports.update = async (req, res) => {
  try {
    const kolam = await pastikanKolam(req, res);
    if (!kolam) return undefined;

    const data = await SesiKolam.findOne({ where: { id: req.params.id, kolamId: kolam.id } });
    if (!data) return gagal(res, 404, 'Sesi tidak ditemukan untuk kolam ini');

    const nama = req.body.nama === undefined ? data.nama : String(req.body.nama).trim();
    if (nama === '') return gagal(res, 400, 'nama sesi wajib diisi');
    if (nama.length > 50) return gagal(res, 400, 'nama sesi maksimal 50 karakter');

    const jamMulai = req.body.jamMulai === undefined ? data.jamMulai : req.body.jamMulai;
    const jamSelesai = req.body.jamSelesai === undefined ? data.jamSelesai : req.body.jamSelesai;
    const jam = validasiJam(jamMulai, jamSelesai);
    if (jam.error) return gagal(res, 400, jam.error);

    const aktif = req.body.isAktif === undefined ? data.isAktif : Boolean(req.body.isAktif);
    if (aktif && (await bertabrakan(kolam.id, jam.mulai, jam.selesai, data.id))) {
      return gagal(res, 400, 'jam sesi bertabrakan dengan sesi lain yang aktif di kolam ini');
    }

    let kuota = data.kuota;
    if (req.body.kuota !== undefined) {
      if (req.body.kuota === null) {
        kuota = null;
      } else {
        const q = Number(req.body.kuota);
        if (!Number.isInteger(q) || q < 1 || q > 10000) return gagal(res, 400, 'kuota harus bilangan bulat 1-10000');
        kuota = q;
      }
    }

    await data.update({ nama, jamMulai, jamSelesai, isAktif: aktif, kuota });
    return res.json({ success: true, data });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return gagal(res, 400, 'nama sesi sudah dipakai di kolam ini');
    }
    return gagal(res, 500, err.message);
  }
};

exports.delete = async (req, res) => {
  try {
    const kolam = await pastikanKolam(req, res);
    if (!kolam) return undefined;
    const data = await SesiKolam.findOne({ where: { id: req.params.id, kolamId: kolam.id } });
    if (!data) return gagal(res, 404, 'Sesi tidak ditemukan untuk kolam ini');
    await data.destroy();
    return res.json({ success: true, message: 'Sesi dihapus' });
  } catch (err) {
    return gagal(res, 500, err.message);
  }
};

module.exports.STATUS_BAIK = STATUS_BAIK;
