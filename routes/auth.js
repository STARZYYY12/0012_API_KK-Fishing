const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');

const router = express.Router();

const authValidation = [
  body('name').optional().trim().isLength({ min: 3, max: 100 }).withMessage('Name minimal 3 karakter'),
  body('email').isEmail().withMessage('Email tidak valid'),
  body('password').isLength({ min: 8 }).withMessage('Password minimal 8 karakter'),
];

router.post('/register', authValidation, authController.register);
router.post('/login', authValidation, authController.login);
router.post('/refresh', authController.refresh);

module.exports = router;
