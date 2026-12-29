const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const laporanController = require('../controllers/laporanController');

const router = express.Router();

// Fase 3: dashboard & laporan pendapatan — hanya ADMIN (kasir & customer 403).
// Guard dipasang PER ROUTE (bukan router.use) supaya path /api lain yang tidak dikenal
// tetap jatuh ke handler 404, bukan dibalas 403 "Akses ditolak".
const hanyaAdmin = [authenticate, authorize('ADMIN')];

router.get('/laporan/ringkasan', hanyaAdmin, laporanController.ringkasan);
router.get('/laporan/pendapatan', hanyaAdmin, laporanController.pendapatan);
router.get('/dashboard', hanyaAdmin, laporanController.dashboard);

module.exports = router;
