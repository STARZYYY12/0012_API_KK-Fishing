const express = require('express');
const { body } = require('express-validator');
const authenticate = require('../middleware/auth');
const authController = require('../controllers/authController');

const router = express.Router();

const authValidation = [
  body('name').optional().trim().isLength({ min: 3, max: 100 }).withMessage('Name minimal 3 karakter'),
  // Email dinormalisasi (trim + lowercase) SEBELUM divalidasi, disimpan, dan dicari.
  // Tanpa ini, " admin@x.com " atau "Admin@X.com" gagal walau formatnya benar.
  body('email')
    .trim()
    .toLowerCase()
    .notEmpty().withMessage('Email wajib diisi')
    .isEmail().withMessage('Email tidak valid'),
  body('password').isLength({ min: 8 }).withMessage('Password minimal 8 karakter'),
];

router.post('/register', authValidation, authController.register);
router.post('/login', authValidation, authController.login);
router.post('/refresh', authController.refresh);
// Logout wajib login: token yang dipakai mencabut refresh token milik pengguna itu.
router.post('/logout', authenticate, authController.logout);

module.exports = router;
