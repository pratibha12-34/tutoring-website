const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { register, registerClaimedTeacher } = require('../controllers/registerController');

const router = express.Router();
const teacherClaimLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many teacher account setup attempts. Please try again later.' }
});

router.get('/', (req, res) => {
    res.json({ message: 'Registration API is ready. Submit the registration form to create an account.' });
});

router.post('/', register);
router.post('/teacher-claim', teacherClaimLimiter, registerClaimedTeacher);

module.exports = router;
