const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const {
    getMyTeacherAccount,
    updateMyTeacherAccount
} = require('../controllers/teacherAccountController');
const { getMyTeacherApplicationStatus } = require('../controllers/teacherApplicationController');
const {
    getMyTeacherSalary,
    getAdminTeachers,
    createTeacher,
    updateTeacher,
    removeTeacher,
    recordTeacherSalaryPayout
} = require('../controllers/teacherController');

const router = express.Router();

router.get('/account', authenticate, requireRole('teacher'), getMyTeacherAccount);
router.patch('/account', authenticate, requireRole('teacher'), updateMyTeacherAccount);
router.get('/application', authenticate, getMyTeacherApplicationStatus);
router.get('/', authenticate, requireRole('teacher'), getMyTeacherSalary);
router.get('/admin', authenticate, requireRole('admin'), getAdminTeachers);
router.post('/', authenticate, requireRole('admin'), createTeacher);
router.post('/:id/payouts', authenticate, requireRole('admin'), recordTeacherSalaryPayout);
router.put('/:id', authenticate, requireRole('admin'), updateTeacher);
router.delete('/:id', authenticate, requireRole('admin'), removeTeacher);

module.exports = router;
