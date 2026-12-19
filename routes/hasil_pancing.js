const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/role');
const hasilPancingController = require('../controllers/hasilPancingController');

const router = express.Router();

router.get('/', authenticate, hasilPancingController.getAll);
router.get('/:id', authenticate, hasilPancingController.getById);
router.post('/', authenticate, hasilPancingController.create);
router.put('/:id', authenticate, hasilPancingController.update);
router.delete('/:id', authenticate, authorize('ADMIN'), hasilPancingController.delete);

module.exports = router;
