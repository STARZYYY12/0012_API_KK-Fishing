const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const kolamController = require('../controllers/kolamController');
const sesiKolamController = require('../controllers/sesiKolamController');
const ketersediaanController = require('../controllers/ketersediaanController');

const router = express.Router();

router.get('/', kolamController.getAll);
router.get('/:id', kolamController.getById);
// Tulis: Admin saja (kasir tidak boleh kelola kolam/menu/kategori sesuai keputusan)
router.post('/', authenticate, authorize('ADMIN'), kolamController.create);
router.put('/:id', authenticate, authorize('ADMIN'), kolamController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), kolamController.delete);

// Jadwal sesi mancing per kolam (admin menentukan jamnya).
// Baca publik (dipakai layar booking customer), tulis khusus ADMIN.
router.get('/:kolamId/sesi', sesiKolamController.getAll);
// Ketersediaan tanggal tertentu (jam sesi / jam operasional + jumlah terisi + sisa kuota).
router.get('/:id/ketersediaan', ketersediaanController.get);
router.post('/:kolamId/sesi', authenticate, authorize('ADMIN'), sesiKolamController.create);
router.put('/:kolamId/sesi/:id', authenticate, authorize('ADMIN'), sesiKolamController.update);
router.delete('/:kolamId/sesi/:id', authenticate, authorize('ADMIN'), sesiKolamController.delete);

module.exports = router;
