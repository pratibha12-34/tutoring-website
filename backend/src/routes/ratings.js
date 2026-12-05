const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getMyRating, submitRating } = require('../controllers/ratingController');

const router = express.Router();

router.get('/:itemType/:itemId/mine', authenticate, getMyRating);
router.post('/:itemType/:itemId', authenticate, submitRating);

module.exports = router;
