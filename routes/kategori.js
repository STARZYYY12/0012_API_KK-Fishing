const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const kategoriController = require('../controllers/kategoriController');

const router = express.Router();

router.get('/', kategoriController.getAll);
router.get('/:id', kategoriController.getById);
// Tulis: Admin saja (kasir tidak boleh kelola kolam/menu/kategori sesuai keputusan)
router.post('/', authenticate, authorize('ADMIN'), kategoriController.create);
router.put('/:id', authenticate, authorize('ADMIN'), kategoriController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), kategoriController.delete);

module.exports = router;
