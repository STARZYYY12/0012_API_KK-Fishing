const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const pesananController = require('../controllers/pesananController');

const router = express.Router();

router.get('/', authenticate, pesananController.getAll);
router.get('/:id', authenticate, pesananController.getById);
router.post('/from-cart', authenticate, pesananController.createFromCart);
router.patch('/:id/cancel', authenticate, authorize('ADMIN', 'KASIR'), pesananController.cancel);
router.patch('/:id/status', authenticate, authorize('ADMIN', 'KASIR'), pesananController.updateStatus);

module.exports = router;
