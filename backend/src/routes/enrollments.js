const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    getMyEnrollments,
    getStudentEnrollmentOverview,
    enroll,
    getPendingCoursePayments,
    getConfirmedCashCoursePayments,
    reviewCoursePayment
} = require('../controllers/enrollmentController');

const router = express.Router();

router.get('/mine', authenticate, requireRole('student'), getMyEnrollments);
router.get('/admin', authenticate, requireRole('admin'), getStudentEnrollmentOverview);
router.post('/', authenticate, requireRole('student'), enroll);
router.get('/payments/pending', authenticate, requireRole('admin'), getPendingCoursePayments);
router.get('/payments/cash-confirmed', authenticate, requireRole('admin'), getConfirmedCashCoursePayments);
router.patch('/payments/:paymentId', authenticate, requireRole('admin'), reviewCoursePayment);

module.exports = router;
