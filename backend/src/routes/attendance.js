const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { getAttendanceForAdmin, getMyAttendance, markAttendance } = require('../controllers/attendanceController');

const router = express.Router();

router.get('/admin', authenticate, requireRole('admin'), getAttendanceForAdmin);

router.use(authenticate, requireRole('teacher'));
router.get('/mine', getMyAttendance);
router.post('/', markAttendance);

module.exports = router;
