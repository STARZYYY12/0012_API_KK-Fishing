const express = require('express');
const keranjangController = require('../controllers/keranjangController');

const router = express.Router();

router.get('/', keranjangController.getAll);
router.post('/', keranjangController.addItem);
router.patch('/:id', keranjangController.updateItem);
router.delete('/:id', keranjangController.removeItem);

module.exports = router;
