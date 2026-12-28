const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const laporanController = require('../controllers/laporanController');

const router = express.Router();

// Fase 3: dashboard & laporan pendapatan — hanya ADMIN (kasir & customer 403).
router.use(authenticate, authorize('ADMIN'));

router.get('/laporan/ringkasan', laporanController.ringkasan);
router.get('/laporan/pendapatan', laporanController.pendapatan);
router.get('/dashboard', laporanController.dashboard);

module.exports = router;
