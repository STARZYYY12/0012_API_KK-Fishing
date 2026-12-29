const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const produkController = require('../controllers/produkController');
const { uploadFotoProduk } = require('../middleware/upload');

const router = express.Router();

router.get('/', produkController.getAll);
router.get('/:id', produkController.getById);
// Tulis: Admin saja (kasir tidak boleh kelola kolam/menu/kategori sesuai keputusan)
router.post('/', authenticate, authorize('ADMIN'), produkController.create);
router.put('/:id', authenticate, authorize('ADMIN'), produkController.update);
// Foto produk: JPEG/PNG maks 2 MB, disimpan di uploads/produk/ (Fase 4).
router.post('/:id/foto', authenticate, authorize('ADMIN'), uploadFotoProduk, produkController.uploadFoto);
router.delete('/:id', authenticate, authorize('ADMIN'), produkController.delete);

module.exports = router;
