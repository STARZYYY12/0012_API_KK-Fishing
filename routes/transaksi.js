const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const transaksiController = require('../controllers/transaksiController');

const router = express.Router();

// Baca: Customer(miliknya) + Admin(semua); Kasir ditolak (di controller).
router.get('/', authenticate, transaksiController.getAll);
router.get('/:id', authenticate, transaksiController.getById);

// Tulis transaksi: Admin saja (SRS 4.3: kasir tidak menangani transaksi).
router.post('/', authenticate, authorize('ADMIN'), transaksiController.create);
router.put('/:id', authenticate, authorize('ADMIN'), transaksiController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), transaksiController.delete);

module.exports = router;
