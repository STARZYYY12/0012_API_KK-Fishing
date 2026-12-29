const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const keranjangController = require('../controllers/keranjangController');

const router = express.Router();

// Keranjang = fitur Customer. Identitas dari token; Admin/Kasir 403 (SRS 4.3, SEC-3).
router.use(authenticate, authorize('CUSTOMER'));

router.get('/', keranjangController.getAll);
router.post('/', keranjangController.addItem);
router.patch('/:id', keranjangController.updateItem);
router.delete('/:id', keranjangController.removeItem);

module.exports = router;
