const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const bookingController = require('../controllers/bookingController');

const router = express.Router();

// Baca: Customer(miliknya) + Admin(semua) — di controller.
router.get('/', authenticate, bookingController.getAll);
router.get('/:id', authenticate, bookingController.getById);

// Buat booking: customer (identitas dari token).
router.post('/', authenticate, bookingController.create);

// Ubah status booking + terima pembayaran: KASIR (RBAC versi 3).
router.patch('/:id/status', authenticate, authorize('KASIR'), bookingController.updateStatus);

// Batal booking: customer(miliknya, saat PENDING) atau KASIR — di controller.
router.patch('/:id/cancel', authenticate, authorize('KASIR', 'CUSTOMER'), bookingController.cancel);

module.exports = router;
