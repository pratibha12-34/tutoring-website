const Enrollment = require('../models/enrollment');
const Register = require('../models/register');
const StudentFee = require('../models/studentFee');

async function ensureTuitionCourseEnrollments(studentId) {
    const [student, fee] = await Promise.all([
        Register.findOne({ _id: studentId, role: 'student' })
            .select('tuitionCourseIds tuitionRequestStatus')
            .lean(),
        StudentFee.findOne({ studentId })
            .select('totalFee paidAmount')
            .lean()
    ]);

    if (
        !student
        || student.tuitionRequestStatus !== 'approved'
        || !student.tuitionCourseIds?.length
        || !fee
        || Math.round(fee.paidAmount * 100) < Math.round(fee.totalFee * 100)
    ) {
        return false;
    }

    await Enrollment.bulkWrite(student.tuitionCourseIds.map((itemId) => ({
        updateOne: {
            filter: { studentId, itemType: 'course', itemId },
            update: { $setOnInsert: { studentId, itemType: 'course', itemId } },
            upsert: true
        }
    })));

    return true;
}

module.exports = { ensureTuitionCourseEnrollments };
