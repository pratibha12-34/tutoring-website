const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    deletePushSubscription,
    savePushSubscription
} = require('../controllers/pushSubscriptionController');

const router = express.Router();

router.post('/push-subscriptions', authenticate, requireRole('admin'), savePushSubscription);
router.delete('/push-subscriptions', authenticate, requireRole('admin'), deletePushSubscription);

module.exports = router;
