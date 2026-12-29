const express = require('express');
const { Op } = require('sequelize');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const User = require('../models/user');

const router = express.Router();

// Daftar customer — HANYA BACA (read-only) untuk admin.
// Admin tidak boleh mengubah/menghapus data customer dari endpoint ini.
// Nama endpoint: /api/customers (mengikuti pola /api/<resource> yang sudah dipakai,
// sedangkan akun staf tetap di /api/users — lihat README).
router.use(authenticate, authorize('ADMIN'));

const ATTR = ['id', 'kode', 'name', 'email', 'role', 'is_active'];

router.get('/', async (req, res) => {
  try {
    const where = { role: 'CUSTOMER' };
    const cari = req.query.cari;
    if (cari !== undefined && String(cari).trim() !== '') {
      const kata = `%${String(cari).trim()}%`;
      where[Op.or] = [{ name: { [Op.iLike]: kata } }, { email: { [Op.iLike]: kata } }];
    }
    const data = await User.findAll({ where, attributes: ATTR, order: [['id', 'ASC']] });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const data = await User.findOne({ where: { id: req.params.id, role: 'CUSTOMER' }, attributes: ATTR });
    if (!data) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Tidak ada POST/PUT/DELETE: customer hanya bisa membaca.
module.exports = router;
