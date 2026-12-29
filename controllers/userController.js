const { Op } = require('sequelize');
const bcrypt = require('bcrypt');
const User = require('../models/user');

const ROLE_VALID = ['ADMIN', 'KASIR'];
const ATTR = ['id', 'kode', 'name', 'email', 'role', 'is_active'];
const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const deny = (res) => res.status(403).json({ success: false, message: 'Akses ditolak' });
const isAdmin = (req) => req.user && req.user.role === 'ADMIN';

// GET /api/users?role=KASIR&cari=nama&aktif=true
// Hanya akun staf (ADMIN/KASIR) yang ditampilkan; customer tidak dikelola di sini.
exports.getAll = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);

    const { role, cari, aktif } = req.query;
    const where = {};

    if (role !== undefined) {
      if (!ROLE_VALID.includes(role)) {
        return res.status(400).json({ success: false, message: 'role harus ADMIN atau KASIR' });
      }
      where.role = role;
    } else {
      where.role = { [Op.in]: ROLE_VALID };
    }

    if (cari !== undefined && String(cari).trim() !== '') {
      const kata = `%${String(cari).trim()}%`;
      where[Op.or] = [{ name: { [Op.iLike]: kata } }, { email: { [Op.iLike]: kata } }];
    }

    if (aktif !== undefined) where.is_active = String(aktif) === 'true';

    const data = await User.findAll({ where, attributes: ATTR, order: [['id', 'ASC']] });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.getById = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    const data = await User.findByPk(req.params.id, { attributes: ATTR });
    if (!data) return res.status(404).json({ success: false, message: 'Akun tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/users  { name, email, password, role }
exports.create = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    const { name, password, role } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!name || !email || !password || !role) {
      return res.status(400).json({ success: false, message: 'name, email, password, role wajib diisi' });
    }
    if (!POLA_EMAIL.test(String(email))) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ success: false, message: 'Password minimal 8 karakter' });
    }
    if (!ROLE_VALID.includes(role)) {
      return res.status(400).json({ success: false, message: 'role harus ADMIN atau KASIR' });
    }

    const sudahAda = await User.findOne({ where: { email } });
    if (sudahAda) return res.status(400).json({ success: false, message: 'Email sudah terdaftar' });

    const hash = await bcrypt.hash(String(password), 10);
    const user = await User.create({ name, email, password_hash: hash, role, is_active: true });

    // Kode akun mengikuti id (ADM001 untuk admin, KSR001 untuk kasir).
    user.kode = (role === 'ADMIN' ? 'ADM' : 'KSR') + String(user.id).padStart(3, '0');
    await user.save();

    const data = { id: user.id, kode: user.kode, name: user.name, email: user.email, role: user.role, is_active: user.is_active };
    res.status(201).json({ success: true, data });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PUT /api/users/:id  { name, email, role, password? }
exports.update = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Akun tidak ditemukan' });

    const { name, role, password } = req.body;
    const email = req.body.email === undefined ? undefined : String(req.body.email).trim().toLowerCase();
    const perubahan = {};

    if (name !== undefined) {
      if (String(name).trim() === '') return res.status(400).json({ success: false, message: 'name tidak boleh kosong' });
      perubahan.name = name;
    }
    if (email !== undefined) {
      if (!POLA_EMAIL.test(String(email))) return res.status(400).json({ success: false, message: 'Format email tidak valid' });
      const bentrok = await User.findOne({ where: { email, id: { [Op.ne]: user.id } } });
      if (bentrok) return res.status(400).json({ success: false, message: 'Email sudah dipakai akun lain' });
      perubahan.email = email;
    }
    if (role !== undefined) {
      if (!ROLE_VALID.includes(role)) return res.status(400).json({ success: false, message: 'role harus ADMIN atau KASIR' });
      if (user.id === req.user.id && role !== user.role) {
        return res.status(400).json({ success: false, message: 'Tidak bisa mengubah role akun sendiri' });
      }
      perubahan.role = role;
    }
    if (password !== undefined && String(password).trim() !== '') {
      if (String(password).length < 8) return res.status(400).json({ success: false, message: 'Password minimal 8 karakter' });
      perubahan.password_hash = await bcrypt.hash(String(password), 10);
    }

    await user.update(perubahan);
    res.json({
      success: true,
      data: { id: user.id, kode: user.kode, name: user.name, email: user.email, role: user.role, is_active: user.is_active },
    });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/users/:id/nonaktifkan — admin tidak boleh menonaktifkan akunnya sendiri.
exports.nonaktifkan = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Tidak bisa menonaktifkan akun sendiri' });
    }
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Akun tidak ditemukan' });
    await user.update({ is_active: false });
    res.json({ success: true, data: { id: user.id, is_active: user.is_active } });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

exports.aktifkan = async (req, res) => {
  try {
    if (!isAdmin(req)) return deny(res);
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'Akun tidak ditemukan' });
    await user.update({ is_active: true });
    res.json({ success: true, data: { id: user.id, is_active: user.is_active } });
  } catch (err) {
    console.error('[controllers/userController.js]', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};
