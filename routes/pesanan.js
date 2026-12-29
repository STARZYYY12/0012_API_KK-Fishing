const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const pesananController = require('../controllers/pesananController');

const router = express.Router();

router.get('/', authenticate, pesananController.getAll);
router.get('/:id', authenticate, pesananController.getById);
router.post('/from-cart', authenticate, pesananController.createFromCart);
// Batalkan pesanan: KASIR saja (admin & customer tidak membatalkan pesanan).
router.patch('/:id/cancel', authenticate, authorize('KASIR'), pesananController.cancel);
// Proses pesanan (sampai SELESAI + transaksi otomatis): KASIR (RBAC versi 3).
router.patch('/:id/status', authenticate, authorize('KASIR'), pesananController.updateStatus);

module.exports = router;
