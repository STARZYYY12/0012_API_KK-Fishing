const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const bookingController = require('../controllers/bookingController');

const router = express.Router();

router.get('/', authenticate, bookingController.getAll);
router.get('/:id', authenticate, bookingController.getById);
router.post('/', authenticate, bookingController.create);
router.patch('/:id/status', authenticate, authorize('ADMIN', 'KASIR'), bookingController.updateStatus);
router.patch('/:id/cancel', authenticate, bookingController.cancel);

module.exports = router;
