const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    createResumeUploadUrl,
    getAdminTeacherApplications,
    reviewTeacherApplication,
    submitPublicTeacherApplication
} = require('../controllers/teacherApplicationController');

const router = express.Router();
const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many resume uploads. Please try again later.' }
});
const submitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many teacher applications were submitted. Please try again later.' }
});

router.post('/resume/upload-url', uploadLimiter, createResumeUploadUrl);
router.post('/', submitLimiter, submitPublicTeacherApplication);
router.get('/admin', authenticate, requireRole('admin'), getAdminTeacherApplications);
router.patch('/admin/:applicationId', authenticate, requireRole('admin'), reviewTeacherApplication);

module.exports = router;
