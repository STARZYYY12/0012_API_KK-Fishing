const express = require('express');
const authenticate = require('../middleware/auth');
const hasilPancingController = require('../controllers/hasilPancingController');

const router = express.Router();

// Semua pembagian peran & kepemilikan ditangani controller:
// CUSTOMER = miliknya (CRUD sendiri), ADMIN = semua (oversight), KASIR = ditolak.
router.get('/', authenticate, hasilPancingController.getAll);
router.get('/:id', authenticate, hasilPancingController.getById);
router.post('/', authenticate, hasilPancingController.create);
router.put('/:id', authenticate, hasilPancingController.update);
router.delete('/:id', authenticate, hasilPancingController.delete);

module.exports = router;
