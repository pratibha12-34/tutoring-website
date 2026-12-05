const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    getMyProfilePhoto,
    getMyProfilePhotoFile,
    saveProfilePhoto,
    deleteProfilePhoto
} = require('../controllers/studentProfileController');
const {
    getStudentFees,
    updateStudentFee,
    getMyStudentFee,
    submitStudentPayment,
    getPendingStudentPayments,
    getPendingStudentCashPayments,
    reviewStudentPayment,
    getMyTuitionRequest,
    getTuitionRequests,
    reviewTuitionRequest
} = require('../controllers/studentFeeController');

const router = express.Router();

router.get('/profile/photo', authenticate, requireRole('student'), getMyProfilePhoto);
router.get('/profile/photo/file', authenticate, requireRole('student'), getMyProfilePhotoFile);
router.put(
    '/profile/photo',
    authenticate,
    requireRole('student'),
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
    saveProfilePhoto
);
router.delete('/profile/photo', authenticate, requireRole('student'), deleteProfilePhoto);

router.get('/fees/mine', authenticate, requireRole('student'), getMyStudentFee);
router.get('/tuition-request/mine', authenticate, requireRole('student'), getMyTuitionRequest);
router.get('/tuition-requests', authenticate, requireRole('admin'), getTuitionRequests);
router.patch('/tuition-requests/:studentId', authenticate, requireRole('admin'), reviewTuitionRequest);
router.post('/fees/payments', authenticate, requireRole('student'), submitStudentPayment);
router.get('/fees/payments/pending', authenticate, requireRole('admin'), getPendingStudentPayments);
router.get('/fees/cash-payments/pending', authenticate, requireRole('admin'), getPendingStudentCashPayments);
router.patch('/fees/payments/:paymentId', authenticate, requireRole('admin'), reviewStudentPayment);
router.get('/fees', authenticate, requireRole('admin'), getStudentFees);
router.put('/fees/:studentId', authenticate, requireRole('admin'), updateStudentFee);

module.exports = router;
