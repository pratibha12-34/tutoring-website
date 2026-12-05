const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    downloadAdminTeacherResume,
    getAdminTeacherApplications,
    getTeacherAccountClaimDetails,
    reviewTeacherApplication,
    requestTeacherAccountClaim,
    submitPublicTeacherApplication,
    uploadTeacherResume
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
const claimLinkLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many verification link requests. Please try again later.' }
});

router.post('/resume', uploadLimiter, express.raw({ type: '*/*', limit: '4mb' }), uploadTeacherResume);
router.post('/', submitLimiter, submitPublicTeacherApplication);
router.post('/claim-link', claimLinkLimiter, requestTeacherAccountClaim);
router.post('/claim/verify', getTeacherAccountClaimDetails);
router.get('/admin', authenticate, requireRole('admin'), getAdminTeacherApplications);
router.get('/admin/:applicationId/resume', authenticate, requireRole('admin'), downloadAdminTeacherResume);
router.patch('/admin/:applicationId', authenticate, requireRole('admin'), reviewTeacherApplication);

module.exports = router;
