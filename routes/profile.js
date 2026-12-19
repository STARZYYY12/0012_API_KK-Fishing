const express = require('express');
const authenticate = require('../middleware/auth');
const User = require('../models/user');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ['id', 'kode', 'name', 'email', 'role', 'is_active'],
    });
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
