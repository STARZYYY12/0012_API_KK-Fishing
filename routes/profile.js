const express = require('express');
const authenticate = require('../middleware/auth');
const User = require('../models/user');

const router = express.Router();

const ATTR = ['id', 'kode', 'name', 'email', 'role', 'is_active'];

// GET /api/profile — profil user yang sedang login (semua role).
router.get('/', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, { attributes: ATTR });
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/profile — pengguna hanya boleh mengubah NAME miliknya sendiri.
// Email dan role TIDAK bisa diubah lewat endpoint ini (ditolak eksplisit 400).
router.put('/', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });

    const { name } = req.body;

    // Tolak bila klien mencoba mengubah email/role/kode lewat endpoint profil.
    if (req.body.email !== undefined && String(req.body.email).trim().toLowerCase() !== user.email) {
      return res.status(400).json({ success: false, message: 'Email tidak bisa diubah lewat endpoint profil' });
    }
    if (req.body.role !== undefined && req.body.role !== user.role) {
      return res.status(400).json({ success: false, message: 'Role tidak bisa diubah lewat endpoint profil' });
    }
    if (req.body.kode !== undefined && req.body.kode !== user.kode) {
      return res.status(400).json({ success: false, message: 'Kode akun tidak bisa diubah' });
    }

    if (name === undefined) {
      return res.status(400).json({ success: false, message: 'name wajib diisi' });
    }
    const namaBaru = String(name).trim();
    if (namaBaru.length < 3 || namaBaru.length > 100) {
      return res.status(400).json({ success: false, message: 'name harus 3-100 karakter' });
    }

    await user.update({ name: namaBaru });

    const data = await User.findByPk(user.id, { attributes: ATTR });
    res.json({ success: true, message: 'Profil diperbarui', data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
