const TeacherAttendance = require('../models/teacherAttendance');
const { sendAdminPushNotification } = require('../services/pushNotifications');

async function getAttendanceForAdmin(req, res) {
    try {
        const attendance = await TeacherAttendance.find()
            .populate('teacherId', 'username')
            .sort({ updatedAt: -1 })
            .limit(50)
            .lean();
        return res.json(attendance);
    } catch (error) {
        console.error('Could not load teacher attendance updates:', error);
        return res.status(500).json({ error: 'Could not load teacher attendance updates.' });
    }
}

async function getMyAttendance(req, res) {
    try {
        return res.json(await TeacherAttendance.find({ teacherId: req.auth.userId }).sort({ date: -1 }).lean());
    } catch (error) {
        console.error('Could not load teacher attendance:', error);
        return res.status(500).json({ error: 'Could not load your attendance history.' });
    }
}

async function markAttendance(req, res) {
    const date = typeof req.body?.date === 'string' ? req.body.date : '';
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const status = ['p', 'present'].includes(rawStatus) ? 'present'
        : ['a', 'absent'].includes(rawStatus) ? 'absent'
            : ['l', 'leave'].includes(rawStatus) ? 'leave' : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !status) {
        return res.status(400).json({ error: 'Enter a valid date and choose Present, Absent, or Leave.' });
    }
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== date) {
        return res.status(400).json({ error: 'Enter a valid attendance date.' });
    }
    try {
        const attendance = await TeacherAttendance.findOneAndUpdate(
            { teacherId: req.auth.userId, date },
            { $set: { status } },
            { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        void sendAdminPushNotification({
            title: 'Teacher attendance update',
            body: `Teacher ${req.auth.username} marked attendance ${status} for ${date}.`,
            url: '/admin?tab=notifications'
        });
        const displayStatus = status[0].toUpperCase() + status.slice(1);
        return res.json({ message: `Attendance marked ${displayStatus}.`, attendance });
    } catch (error) {
        console.error('Could not record teacher attendance:', error);
        return res.status(500).json({ error: 'Could not record attendance. Please try again.' });
    }
}

module.exports = { getAttendanceForAdmin, getMyAttendance, markAttendance };
