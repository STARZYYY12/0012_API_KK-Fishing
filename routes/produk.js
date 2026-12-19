const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const produkController = require('../controllers/produkController');

const router = express.Router();

router.get('/', produkController.getAll);
router.get('/:id', produkController.getById);
router.post('/', authenticate, authorize('ADMIN', 'KASIR'), produkController.create);
router.put('/:id', authenticate, authorize('ADMIN', 'KASIR'), produkController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), produkController.delete);

module.exports = router;
