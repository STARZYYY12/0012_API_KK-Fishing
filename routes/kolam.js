const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const kolamController = require('../controllers/kolamController');

const router = express.Router();

router.get('/', kolamController.getAll);
router.get('/:id', kolamController.getById);
// Tulis: Admin saja (kasir tidak boleh kelola kolam/menu/kategori sesuai keputusan)
router.post('/', authenticate, authorize('ADMIN'), kolamController.create);
router.put('/:id', authenticate, authorize('ADMIN'), kolamController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), kolamController.delete);

module.exports = router;
