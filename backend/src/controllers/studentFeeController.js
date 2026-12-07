const mongoose = require('mongoose');
const Register = require('../models/register');
const Course = require('../models/courses');
const Enrollment = require('../models/enrollment');
const StudentFee = require('../models/studentFee');
const { ensureTuitionCourseEnrollments } = require('../services/tuitionEnrollment');
const { sendAdminPushNotification } = require('../services/pushNotifications');

function createTuitionFeeError(message) {
    const error = new Error(message);
    error.statusCode = 409;
    return error;
}

async function getSelectedCoursesTotal(courseIds) {
    const courses = await Course.find({ _id: { $in: courseIds } }).select('course_fee').lean();
    if (courses.length !== courseIds.length) {
        throw createTuitionFeeError('One or more selected courses are no longer available. Update the tuition request before approving it.');
    }

    const totalFee = courses.reduce((total, course) => {
        const courseFee = Number(course.course_fee ?? 0);
        if (!Number.isFinite(courseFee) || courseFee < 0) {
            throw createTuitionFeeError('A selected course has an invalid fee. Correct the course fee before approving the tuition request.');
        }
        return total + courseFee;
    }, 0);
    return Math.round(totalFee * 100) / 100;
}

const pendingTuitionAmountExpression = {
    $sum: {
        $map: {
            input: {
                $filter: {
                    input: { $ifNull: ['$payments', []] },
                    as: 'payment',
                    cond: { $eq: ['$$payment.status', 'pending'] }
                }
            },
            as: 'pendingPayment',
            in: '$$pendingPayment.amount'
        }
    }
};

async function saveTuitionFeeTotal(studentId, totalFee) {
    const fee = await StudentFee.findOneAndUpdate(
        {
            studentId,
            $expr: {
                $lte: [
                    { $add: ['$paidAmount', pendingTuitionAmountExpression] },
                    totalFee
                ]
            }
        },
        { $set: { totalFee } },
        { returnDocument: 'after', runValidators: true }
    ).lean();
    if (fee) return fee;

    const existingFee = await StudentFee.findOne({ studentId }).lean();
    if (existingFee) {
        throw createTuitionFeeError('The selected course fees are less than payments already made or awaiting confirmation. Review the student’s existing fee balance before approving.');
    }

    try {
        return await StudentFee.create({ studentId, totalFee, paidAmount: 0 });
    } catch (error) {
        if (error.code !== 11000) throw error;
        const updatedFee = await StudentFee.findOneAndUpdate(
            {
                studentId,
                $expr: {
                    $lte: [
                        { $add: ['$paidAmount', pendingTuitionAmountExpression] },
                        totalFee
                    ]
                }
            },
            { $set: { totalFee } },
            { returnDocument: 'after', runValidators: true }
        ).lean();
        if (updatedFee) return updatedFee;
        throw createTuitionFeeError('The student’s fee record changed while the tuition request was being approved. Refresh and try again.');
    }
}

async function ensureApprovedTuitionFee(studentId) {
    const student = await Register.findOne({
        _id: studentId,
        role: 'student',
        tuitionRequestStatus: 'approved',
        tuitionCourseIds: { $exists: true, $ne: [] }
    }).select('tuitionCourseIds').lean();
    if (!student) return null;

    const existingFee = await StudentFee.findOne({ studentId }).lean();
    if (existingFee) return existingFee;

    const totalFee = await getSelectedCoursesTotal(student.tuitionCourseIds);
    try {
        return await StudentFee.create({ studentId, totalFee, paidAmount: 0 });
    } catch (error) {
        if (error.code !== 11000) throw error;
        return StudentFee.findOne({ studentId }).lean();
    }
}

function formatStudentFee(student, fee) {
    const totalFee = fee?.totalFee ?? null;
    const paidAmount = fee?.paidAmount ?? null;
    return {
        id: student._id,
        username: student.username,
        email: student.email,
        registeredAt: student.createdAt,
        totalFee,
        paidAmount,
        remaining: totalFee == null || paidAmount == null ? null : totalFee - paidAmount,
        payments: (fee?.payments || [])
            .slice()
            .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt))
            .map((payment) => ({
                id: payment._id,
                amount: payment.amount,
                paymentMethod: payment.paymentMethod || 'upi',
                utr: payment.utr || '',
                status: payment.status,
                submittedAt: payment.submittedAt,
                reviewedAt: payment.reviewedAt
            }))
    };
}

async function getStudentFees(req, res) {
    try {
        const enrolledStudentIds = await Enrollment.distinct('studentId', { itemType: 'course' });
        const feeRecords = await StudentFee.find().select('studentId').lean();
        const studentIds = [...new Set([
            ...enrolledStudentIds.map((id) => id.toString()),
            ...feeRecords.map((fee) => fee.studentId.toString())
        ])];
        const students = await Register.find({ role: 'student', _id: { $in: studentIds } })
            .select('username email createdAt')
            .sort({ username: 1 })
            .lean();
        const fees = await StudentFee.find({ studentId: { $in: students.map((student) => student._id) } }).lean();
        const feesByStudentId = new Map(fees.map((fee) => [fee.studentId.toString(), fee]));
        return res.json(students.map((student) => formatStudentFee(
            student,
            feesByStudentId.get(student._id.toString())
        )));
    } catch (error) {
        console.error('Could not load student fees:', error);
        return res.status(500).json({ error: 'Could not load student fee details.' });
    }
}

async function updateStudentFee(req, res) {
    const studentId = req.params.studentId;
    if (!mongoose.isValidObjectId(studentId)) return res.status(400).json({ error: 'Invalid student ID.' });

    const totalFeeInput = req.body?.totalFee;
    const paidAmountInput = req.body?.paidAmount;
    const isNumericInput = (value) => typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
    const totalFee = isNumericInput(totalFeeInput) ? Number(totalFeeInput) : NaN;
    const paidAmount = isNumericInput(paidAmountInput) ? Number(paidAmountInput) : NaN;
    if (!Number.isFinite(totalFee) || totalFee < 0) {
        return res.status(400).json({ error: 'Enter a valid non-negative total fee.' });
    }
    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
        return res.status(400).json({ error: 'Enter a valid non-negative paid amount.' });
    }
    if (paidAmount > totalFee) {
        return res.status(400).json({ error: 'The paid amount cannot exceed the total fee.' });
    }

    try {
        const student = await Register.findOne({ _id: studentId, role: 'student' })
            .select('username email createdAt')
            .lean();
        if (!student) return res.status(404).json({ error: 'Student account not found.' });

        const fee = await StudentFee.findOneAndUpdate(
            { studentId: student._id },
            { $set: { totalFee, paidAmount } },
            { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
        ).lean();

        return res.json(formatStudentFee(student, fee));
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Fee details for this student were changed at the same time. Refresh and try again.' });
        }
        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: 'Check the total fee and paid amount.' });
        }
        console.error('Could not update student fees:', error);
        return res.status(500).json({ error: 'Could not save student fee details.' });
    }
}

function getUpiDetails() {
    const vpa = process.env.UPI_VPA?.trim() || '';
    const merchantName = process.env.UPI_MERCHANT_NAME?.trim() || 'Garvit Classes';
    return {
        enabled: /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(vpa),
        vpa,
        merchantName
    };
}

async function getMyStudentFee(req, res) {
    try {
        const fee = await ensureApprovedTuitionFee(req.auth.userId)
            || await StudentFee.findOne({ studentId: req.auth.userId }).lean();
        return res.json({
            fee: fee ? {
                totalFee: fee.totalFee,
                paidAmount: fee.paidAmount,
                remaining: fee.totalFee - fee.paidAmount,
                payments: (fee.payments || [])
                    .slice()
                    .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt))
                    .map((payment) => ({
                        ...payment,
                        paymentMethod: payment.paymentMethod || 'upi',
                        utr: payment.utr || ''
                    }))
            } : null,
            upi: getUpiDetails()
        });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
        console.error('Could not load student payment details:', error);
        return res.status(500).json({ error: 'Could not load your payment details.' });
    }
}

async function submitStudentPayment(req, res) {
    const paymentMethod = req.body?.paymentMethod || 'upi';
    if (!['upi', 'cash'].includes(paymentMethod)) {
        return res.status(400).json({ error: 'Choose UPI or cash as the payment method.' });
    }

    const amountInput = req.body?.amount;
    const amountText = typeof amountInput === 'number' || (typeof amountInput === 'string' && amountInput.trim() !== '')
        ? String(amountInput).trim()
        : '';
    const amount = amountText
        ? Number(amountInput)
        : NaN;

    if (!Number.isFinite(amount) || amount <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amountText)) {
        return res.status(400).json({ error: 'Enter a valid payment amount with up to two decimal places.' });
    }
    const utr = typeof req.body?.utr === 'string' ? req.body.utr.trim().toUpperCase() : '';
    if (paymentMethod === 'upi' && !/^[A-Z0-9/-]{6,80}$/.test(utr)) {
        return res.status(400).json({ error: 'Enter a valid UPI transaction reference (6–80 letters, numbers, / or -).' });
    }
    if (paymentMethod === 'upi' && !getUpiDetails().enabled) {
        return res.status(503).json({ error: 'UPI payments are not configured. Contact the administrator.' });
    }

    try {
        const tuitionRequest = await Register.findOne({ _id: req.auth.userId, role: 'student' })
            .select('username tuitionCourseIds tuitionRequestStatus')
            .lean();
        if (tuitionRequest?.tuitionCourseIds?.length && tuitionRequest.tuitionRequestStatus !== 'approved') {
            return res.status(403).json({ error: 'Wait for an administrator to approve your selected courses before paying tuition fees.' });
        }

        const paymentFilter = {
            studentId: req.auth.userId,
            ...(paymentMethod === 'upi' ? { 'payments.utr': { $ne: utr } } : {}),
            $expr: {
                $let: {
                    vars: {
                        pendingTotal: {
                            $sum: {
                                $map: {
                                    input: {
                                        $filter: {
                                            input: '$payments',
                                            as: 'payment',
                                            cond: { $eq: ['$$payment.status', 'pending'] }
                                        }
                                    },
                                    as: 'pendingPayment',
                                    in: '$$pendingPayment.amount'
                                }
                            }
                        }
                    },
                    in: {
                        $lte: [
                            { $round: [{ $add: ['$paidAmount', '$$pendingTotal', amount] }, 2] },
                            '$totalFee'
                        ]
                    }
                }
            }
        };
        const fee = await StudentFee.findOneAndUpdate(
            paymentFilter,
            {
                $push: {
                    payments: {
                        amount,
                        paymentMethod,
                        ...(paymentMethod === 'upi' ? { utr } : {}),
                        status: 'pending',
                        submittedAt: new Date()
                    }
                }
            },
            { returnDocument: 'after', runValidators: true }
        ).lean();

        if (!fee) {
            const existingFee = await StudentFee.findOne({ studentId: req.auth.userId }).lean();
            if (!existingFee) return res.status(404).json({ error: 'Your fee has not been set by the administrator yet.' });
            if (paymentMethod === 'upi' && (existingFee.payments || []).some((payment) => payment.utr === utr)) {
                return res.status(409).json({ error: 'This transaction reference has already been submitted.' });
            }
            return res.status(400).json({ error: 'The payment amount exceeds the balance available for new payment references.' });
        }

        const submittedPayment = (fee.payments || []).filter((entry) => entry.status === 'pending' && entry.amount === amount).slice(-1)[0];
        void sendAdminPushNotification({
            title: 'Student fee payment awaiting review',
            body: `${paymentMethod === 'cash' ? 'Cash payment' : 'UPI payment'} from ${tuitionRequest?.username || req.auth.username} for ₹${amount.toLocaleString('en-IN')}.`,
            url: '/admin?tab=notifications',
            tag: `student-payment-${submittedPayment?._id?.toString() || req.auth.userId}`
        });
        return res.status(201).json({
            fee: {
                totalFee: fee.totalFee,
                paidAmount: fee.paidAmount,
                remaining: fee.totalFee - fee.paidAmount,
                payments: fee.payments.slice().sort((left, right) => (
                    new Date(right.submittedAt) - new Date(left.submittedAt)
                ))
            },
            message: paymentMethod === 'cash'
                ? 'Cash payment recorded. It will be added to your paid balance after the owner confirms receipt.'
                : 'Payment reference submitted. It will remain pending until an administrator verifies it.'
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'This transaction reference has already been submitted.' });
        }
        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: 'Check the payment amount and transaction reference.' });
        }
        console.error('Could not submit student payment:', error);
        return res.status(500).json({ error: 'Could not submit your payment reference.' });
    }
}

async function getPendingStudentPaymentsByMethod(req, res, paymentMethod) {
    try {
        const methodCondition = paymentMethod === 'cash'
            ? { paymentMethod: 'cash' }
            : { $or: [{ paymentMethod: 'upi' }, { paymentMethod: { $exists: false } }] };
        const feeRecords = await StudentFee.find({
            payments: { $elemMatch: { status: 'pending', ...methodCondition } }
        })
            .populate('studentId', 'username email')
            .lean();
        const payments = feeRecords.flatMap((fee) => (
            (fee.payments || [])
                .filter((payment) => payment.status === 'pending' && (payment.paymentMethod || 'upi') === paymentMethod)
                .map((payment) => {
                    const otherPendingAmount = (fee.payments || [])
                        .filter((entry) => entry.status === 'pending' && entry._id.toString() !== payment._id.toString())
                        .reduce((total, entry) => total + entry.amount, 0);
                    return {
                        id: payment._id,
                        studentId: fee.studentId?._id,
                        username: fee.studentId?.username || 'Unknown student',
                        email: fee.studentId?.email || '',
                        amount: payment.amount,
                        totalFee: fee.totalFee,
                        paidAmount: fee.paidAmount,
                        remainingAmount: Math.max(0, Math.round((fee.totalFee - fee.paidAmount) * 100) / 100),
                        maxAmount: Math.max(0, Math.round((fee.totalFee - fee.paidAmount - otherPendingAmount) * 100) / 100),
                        paymentMethod: payment.paymentMethod || 'upi',
                        utr: payment.utr || '',
                        submittedAt: payment.submittedAt
                    };
                })
        ));
        payments.sort((left, right) => new Date(left.submittedAt) - new Date(right.submittedAt));
        return res.json(payments);
    } catch (error) {
        console.error('Could not load pending student payments:', error);
        return res.status(500).json({ error: 'Could not load pending payment references.' });
    }
}

async function getPendingStudentPayments(req, res) {
    return getPendingStudentPaymentsByMethod(req, res, 'upi');
}

async function getPendingStudentCashPayments(req, res) {
    return getPendingStudentPaymentsByMethod(req, res, 'cash');
}

async function reviewStudentPayment(req, res) {
    const { paymentId } = req.params;
    if (!mongoose.isValidObjectId(paymentId)) return res.status(400).json({ error: 'Invalid payment ID.' });

    const action = req.body?.action;
    if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ error: 'Choose whether to approve or reject the payment.' });
    }

    try {
        const existingFee = await StudentFee.findOne({ 'payments._id': paymentId }).lean();
        if (!existingFee) return res.status(404).json({ error: 'Payment reference not found.' });
        const existingPayment = existingFee.payments.find((payment) => payment._id.toString() === paymentId);
        if (existingPayment?.status !== 'pending') {
            return res.status(409).json({ error: 'This payment reference has already been reviewed.' });
        }

        let receivedAmount = existingPayment.amount;
        if (action === 'approve' && existingPayment.paymentMethod === 'cash' && req.body?.amount !== undefined) {
            const amountInput = req.body.amount;
            const amountText = typeof amountInput === 'number' || (typeof amountInput === 'string' && amountInput.trim() !== '')
                ? String(amountInput).trim()
                : '';
            receivedAmount = amountText ? Number(amountText) : NaN;
            if (!Number.isFinite(receivedAmount) || receivedAmount <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amountText)) {
                return res.status(400).json({ error: 'Enter the actual cash amount received, with up to two decimal places.' });
            }
        }

        const paymentMatch = {
            payments: { $elemMatch: { _id: new mongoose.Types.ObjectId(paymentId), status: 'pending' } }
        };
        const update = {
            $set: {
                'payments.$.status': action === 'approve' ? 'verified' : 'rejected',
                'payments.$.reviewedAt': new Date(),
                'payments.$.reviewedBy': new mongoose.Types.ObjectId(req.auth.userId)
            }
        };
        if (action === 'approve') {
            const otherPendingAmount = {
                $sum: {
                    $map: {
                        input: {
                            $filter: {
                                input: '$payments',
                                as: 'payment',
                                cond: {
                                    $and: [
                                        { $eq: ['$$payment.status', 'pending'] },
                                        { $ne: ['$$payment._id', new mongoose.Types.ObjectId(paymentId)] }
                                    ]
                                }
                            }
                        },
                        as: 'otherPendingPayment',
                        in: '$$otherPendingPayment.amount'
                    }
                }
            };
            paymentMatch.$expr = {
                $lte: [
                    { $round: [{ $add: ['$paidAmount', receivedAmount, otherPendingAmount] }, 2] },
                    '$totalFee'
                ]
            };
            if (existingPayment.paymentMethod === 'cash') {
                update.$set['payments.$.amount'] = receivedAmount;
            }
            update.$inc = { paidAmount: receivedAmount };
        }

        const fee = await StudentFee.findOneAndUpdate(paymentMatch, update, {
            returnDocument: 'after',
            runValidators: true
        }).lean();
        if (fee && action === 'approve') {
            await ensureTuitionCourseEnrollments(fee.studentId);
        }
        if (fee && existingPayment.paymentMethod === 'cash') {
            const remaining = Math.max(0, Math.round((fee.totalFee - fee.paidAmount) * 100) / 100);
            return res.json({
                message: action === 'approve'
                    ? `Cash receipt of ₹${receivedAmount} confirmed. Total paid: ₹${fee.paidAmount}; remaining balance: ₹${remaining}.`
                    : 'Cash payment entry rejected.'
            });
        }
        if (fee) {
            return res.json({
                message: action === 'approve' ? 'Payment verified and fee balance updated.' : 'Payment reference rejected.'
            });
        }

        const latestFee = await StudentFee.findOne({ 'payments._id': paymentId }).lean();
        if (!latestFee) return res.status(404).json({ error: 'Payment reference not found.' });
        const latestPayment = latestFee.payments.find((payment) => payment._id.toString() === paymentId);
        if (latestPayment?.status !== 'pending') {
            return res.status(409).json({ error: 'This payment reference has already been reviewed.' });
        }
        return res.status(409).json({ error: 'Approving this payment would exceed the student’s fee total.' });
    } catch (error) {
        console.error('Could not review student payment:', error);
        return res.status(500).json({ error: 'Could not review the payment reference.' });
    }
}

async function getMyTuitionRequest(req, res) {
    try {
        const student = await Register.findOne({ _id: req.auth.userId, role: 'student' })
            .select('tuitionClass tuitionCourseIds tuitionRequestStatus tuitionReviewedAt')
            .populate('tuitionCourseIds', 'course_id course_name course_class course_subject course_duration course_fee')
            .lean();
        if (!student) return res.status(404).json({ error: 'Student account not found.' });
        return res.json({
            tuitionClass: student.tuitionClass || '',
            status: student.tuitionRequestStatus || null,
            reviewedAt: student.tuitionReviewedAt || null,
            courses: student.tuitionCourseIds || []
        });
    } catch (error) {
        console.error('Could not load student tuition request:', error);
        return res.status(500).json({ error: 'Could not load your tuition request.' });
    }
}

async function getTuitionRequests(req, res) {
    try {
        const students = await Register.find({
            role: 'student',
            tuitionRequestStatus: { $in: ['pending', 'approved', 'rejected'] },
            tuitionCourseIds: { $exists: true, $ne: [] }
        })
            .select('username email tuitionClass tuitionCourseIds tuitionRequestStatus tuitionReviewedAt createdAt')
            .populate('tuitionCourseIds', 'course_id course_name course_class course_subject')
            .sort({ tuitionRequestStatus: 1, createdAt: -1 })
            .lean();
        return res.json(students.map((student) => ({
            id: student._id,
            username: student.username,
            email: student.email,
            tuitionClass: student.tuitionClass,
            courses: student.tuitionCourseIds || [],
            status: student.tuitionRequestStatus,
            createdAt: student.createdAt,
            reviewedAt: student.tuitionReviewedAt
        })));
    } catch (error) {
        console.error('Could not load tuition requests:', error);
        return res.status(500).json({ error: 'Could not load tuition requests.' });
    }
}

async function reviewTuitionRequest(req, res) {
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId)) return res.status(400).json({ error: 'Invalid student ID.' });

    const action = req.body?.action;
    if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ error: 'Choose whether to approve or reject the tuition request.' });
    }

    try {
        const requestFilter = {
            _id: studentId,
            role: 'student',
            tuitionRequestStatus: 'pending',
            tuitionCourseIds: { $exists: true, $ne: [] }
        };
        const requestedStudent = await Register.findOne(requestFilter)
            .select('username tuitionCourseIds')
            .lean();
        if (!requestedStudent) {
            const existing = await Register.findOne({ _id: studentId, role: 'student' })
                .select('tuitionRequestStatus')
                .lean();
            return existing
                ? res.status(409).json({ error: 'This tuition request is no longer pending.' })
                : res.status(404).json({ error: 'Student tuition request not found.' });
        }

        let totalFee = null;
        if (action === 'approve') {
            try {
                totalFee = await getSelectedCoursesTotal(requestedStudent.tuitionCourseIds);
            } catch (error) {
                if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
                throw error;
            }
        }
        const student = await Register.findOneAndUpdate(
            requestFilter,
            {
                $set: {
                    tuitionRequestStatus: action === 'approve' ? 'approved' : 'rejected',
                    tuitionReviewedAt: new Date(),
                    tuitionReviewedBy: req.auth.userId
                }
            },
            { returnDocument: 'after', runValidators: true }
        ).select('username tuitionRequestStatus');

        if (!student) {
            return res.status(409).json({ error: 'This tuition request is no longer pending.' });
        }

        if (action === 'approve') {
            try {
                await saveTuitionFeeTotal(studentId, totalFee);
                await ensureTuitionCourseEnrollments(studentId);
            } catch (error) {
                const rollback = await Register.updateOne(
                    {
                        _id: studentId,
                        tuitionRequestStatus: 'approved',
                        tuitionReviewedBy: req.auth.userId
                    },
                    {
                        $set: {
                            tuitionRequestStatus: 'pending',
                            tuitionReviewedAt: null,
                            tuitionReviewedBy: null
                        }
                    }
                );
                if (!rollback.modifiedCount) {
                    console.error('Could not restore the pending tuition request after fee setup failed:', studentId);
                }
                if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
                throw error;
            }
        }

        return res.json({
            message: action === 'approve'
                ? `Tuition request approved for ${student.username}. Total tuition fee set to ₹${totalFee.toLocaleString('en-IN')}.`
                : `Tuition request rejected for ${student.username}.`,
            status: student.tuitionRequestStatus,
            ...(action === 'approve' ? { totalFee } : {})
        });
    } catch (error) {
        console.error('Could not review tuition request:', error);
        return res.status(500).json({ error: 'Could not review the tuition request.' });
    }
}

module.exports = {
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
};
