const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const transaksiController = require('../controllers/transaksiController');

const router = express.Router();

router.get('/', authenticate, transaksiController.getAll);
router.get('/:id', authenticate, transaksiController.getById);
router.post('/', authenticate, authorize('ADMIN', 'KASIR'), transaksiController.create);
router.put('/:id', authenticate, authorize('ADMIN', 'KASIR'), transaksiController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), transaksiController.delete);

module.exports = router;
