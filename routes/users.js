const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const userController = require('../controllers/userController');

const router = express.Router();

// Manajemen akun staf (ADMIN/KASIR) — hanya ADMIN (SRS 4.3, CRUDS ke-5).
router.use(authenticate, authorize('ADMIN'));

router.get('/', userController.getAll);
router.get('/:id', userController.getById);
router.post('/', userController.create);
router.put('/:id', userController.update);
router.patch('/:id/nonaktifkan', userController.nonaktifkan);
router.patch('/:id/aktifkan', userController.aktifkan);

module.exports = router;
