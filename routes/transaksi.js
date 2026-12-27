const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const transaksiController = require('../controllers/transaksiController');
const { uploadBukti } = require('../middleware/upload');

const router = express.Router();

// Semua endpoint transaksi hanya untuk ADMIN (KASIR & CUSTOMER 403) — SRS 4.3.
// Baca
router.get('/', authenticate, authorize('ADMIN'), transaksiController.getAll);
router.get('/:id', authenticate, authorize('ADMIN'), transaksiController.getById);
router.get('/:id/bukti', authenticate, authorize('ADMIN'), transaksiController.getBukti);

// Catat transaksi: total dihitung server dari pesanan/booking.
router.post('/', authenticate, authorize('ADMIN'), transaksiController.create);

// Tandai LUNAS / BELUM_LUNAS (dibayar_pada diisi server).
router.patch('/:id/status', authenticate, authorize('ADMIN'), transaksiController.updateStatus);

// Bukti bayar (opsional, hanya TRANSFER): JPEG/PNG maks 2 MB, penyimpanan lokal.
router.post('/:id/bukti', authenticate, authorize('ADMIN'), uploadBukti, transaksiController.uploadBukti);

// Tidak ada PUT/DELETE: catatan keuangan tidak bisa diubah nominalnya atau dihapus.

module.exports = router;
