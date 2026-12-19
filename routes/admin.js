const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');

const router = express.Router();

router.get('/profile', authenticate, (req, res) => {
  res.json({ success: true, data: req.user });
});

router.get('/admin-only', authenticate, authorize('ADMIN'), (req, res) => {
  res.json({ success: true, message: 'Hanya ADMIN yang bisa akses' });
});

module.exports = router;
