const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const transaksiController = require('../controllers/transaksiController');
const { uploadBukti } = require('../middleware/upload');

const router = express.Router();

// RBAC versi 3: semua endpoint transaksi hanya untuk KASIR (ADMIN & CUSTOMER 403).
// Baca
router.get('/', authenticate, authorize('KASIR'), transaksiController.getAll);
router.get('/:id', authenticate, authorize('KASIR'), transaksiController.getById);
router.get('/:id/bukti', authenticate, authorize('KASIR'), transaksiController.getBukti);

// Catat transaksi: total dihitung server dari pesanan/booking.
router.post('/', authenticate, authorize('KASIR'), transaksiController.create);

// Tandai LUNAS / BELUM_LUNAS (dibayar_pada diisi server).
router.patch('/:id/status', authenticate, authorize('KASIR'), transaksiController.updateStatus);

// Bukti bayar (opsional, hanya TRANSFER): JPEG/PNG maks 2 MB, penyimpanan lokal.
router.post('/:id/bukti', authenticate, authorize('KASIR'), uploadBukti, transaksiController.uploadBukti);

// Tidak ada PUT/DELETE: catatan keuangan tidak bisa diubah nominalnya atau dihapus.

module.exports = router;
