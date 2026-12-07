const mongoose = require('mongoose');
const Batch = require('../models/batches');
const Course = require('../models/courses');
const Enrollment = require('../models/enrollment');
const CoursePayment = require('../models/coursePayment');
const Register = require('../models/register');
const { ensureTuitionCourseEnrollments } = require('../services/tuitionEnrollment');
const { sendAdminPushNotification } = require('../services/pushNotifications');

async function getMyEnrollments(req, res) {
    try {
        await ensureTuitionCourseEnrollments(req.auth.userId);
        const enrollments = await Enrollment.find({ studentId: req.auth.userId }).sort({ enrolledAt: -1 }).lean();
        const courseIds = enrollments.filter((entry) => entry.itemType === 'course').map((entry) => entry.itemId);
        const batchIds = enrollments.filter((entry) => entry.itemType === 'batch').map((entry) => entry.itemId);
        const [courses, batches, pendingPayments, verifiedPayments, student] = await Promise.all([
            Course.find({ _id: { $in: courseIds } }).lean(),
            Batch.find({ _id: { $in: batchIds } }).lean(),
            CoursePayment.find({ studentId: req.auth.userId, status: 'pending' })
                .populate('courseId', 'course_name')
                .populate('batchId', 'batch_name')
                .sort({ submittedAt: -1 })
                .lean(),
            CoursePayment.find({ studentId: req.auth.userId, status: 'verified' })
                .select('_id itemType courseId batchId amount status')
                .lean(),
            Register.findById(req.auth.userId).select('tuitionCourseIds tuitionRequestStatus').lean()
        ]);
        const verifiedPaymentIds = new Set(verifiedPayments.map((payment) => payment._id.toString()));
        const paymentBalancesByItem = new Map();
        [...pendingPayments, ...verifiedPayments].forEach((payment) => {
            const itemId = payment.itemType === 'course' ? payment.courseId?._id || payment.courseId : payment.batchId?._id || payment.batchId;
            if (!itemId) return;
            const key = `${payment.itemType}:${itemId.toString()}`;
            const balance = paymentBalancesByItem.get(key) || {
                itemType: payment.itemType,
                itemId: itemId.toString(),
                paidAmount: 0,
                pendingAmount: 0
            };
            if (payment.status === 'verified') balance.paidAmount += payment.amount;
            if (payment.status === 'pending') balance.pendingAmount += payment.amount;
            paymentBalancesByItem.set(key, balance);
        });
        const visibleItems = (items, itemType) => items.filter((item) => {
            const enrollment = enrollments.find((entry) => entry.itemType === itemType && entry.itemId.equals(item._id));
            return !enrollment?.coursePaymentId || verifiedPaymentIds.has(enrollment.coursePaymentId.toString());
        });
        const pendingItems = (itemType) => pendingPayments
            .filter((payment) => payment.itemType === itemType)
            .map((payment) => ({
                itemId: (itemType === 'course' ? payment.courseId?._id : payment.batchId?._id)?.toString(),
                itemName: itemType === 'course'
                    ? payment.courseId?.course_name || 'Unavailable course'
                    : payment.batchId?.batch_name || 'Unavailable batch',
                amount: payment.amount,
                paymentMethod: payment.paymentMethod || 'upi',
                utr: payment.paymentMethod === 'cash' ? '' : payment.utr,
                submittedAt: payment.submittedAt,
                status: payment.status
            }));
        return res.json({
            courses: visibleItems(courses, 'course'),
            batches: visibleItems(batches, 'batch'),
            pendingCourses: pendingItems('course'),
            pendingBatches: pendingItems('batch'),
            tuitionCourseIds: (student?.tuitionCourseIds || []).map((itemId) => itemId.toString()),
            tuitionRequestStatus: student?.tuitionRequestStatus || null,
            paymentBalances: {
                courses: [...paymentBalancesByItem.values()].filter((balance) => (
                    balance.itemType === 'course'
                    && !enrollments.some((entry) => entry.itemType === 'course' && entry.itemId.toString() === balance.itemId)
                )),
                batches: [...paymentBalancesByItem.values()].filter((balance) => (
                    balance.itemType === 'batch'
                    && !enrollments.some((entry) => entry.itemType === 'batch' && entry.itemId.toString() === balance.itemId)
                ))
            }
        });
    } catch (error) {
        console.error('Could not load student enrollments:', error);
        return res.status(500).json({ error: 'Could not load your enrolled courses and batches.' });
    }
}

async function getStudentEnrollmentOverview(req, res) {
    try {
        const students = await Register.find({ role: 'student' })
            .select('username email createdAt')
            .sort({ createdAt: 1, _id: 1 })
            .lean();
        const studentIds = students.map((student) => student._id);
        const enrollments = await Enrollment.find({ studentId: { $in: studentIds } })
            .sort({ enrolledAt: 1, _id: 1 })
            .lean();
        const courseIds = enrollments.filter((entry) => entry.itemType === 'course').map((entry) => entry.itemId);
        const batchIds = enrollments.filter((entry) => entry.itemType === 'batch').map((entry) => entry.itemId);
        const [courses, batches] = await Promise.all([
            Course.find({ _id: { $in: courseIds } }).select('course_name').lean(),
            Batch.find({ _id: { $in: batchIds } }).select('batch_name').lean()
        ]);
        const courseNames = new Map(courses.map((course) => [course._id.toString(), course.course_name]));
        const batchNames = new Map(batches.map((batch) => [batch._id.toString(), batch.batch_name]));
        const enrollmentsByStudent = new Map(students.map((student) => [
            student._id.toString(),
            { courses: [], batches: [] }
        ]));

        enrollments.forEach((enrollment) => {
            const studentEnrollments = enrollmentsByStudent.get(enrollment.studentId.toString());
            if (!studentEnrollments) return;
            if (enrollment.itemType === 'course') {
                studentEnrollments.courses.push(courseNames.get(enrollment.itemId.toString()) || 'Unavailable course');
            } else {
                studentEnrollments.batches.push(batchNames.get(enrollment.itemId.toString()) || 'Unavailable batch');
            }
        });

        return res.json({
            totalStudents: students.length,
            students: students.map((student, index) => ({
                sequence: index + 1,
                id: student._id,
                username: student.username,
                email: student.email,
                registeredAt: student.createdAt,
                ...enrollmentsByStudent.get(student._id.toString())
            }))
        });
    } catch (error) {
        console.error('Could not load student enrollment overview:', error);
        return res.status(500).json({ error: 'Could not load the student enrollment list.' });
    }
}

async function enroll(req, res) {
    const itemType = typeof req.body?.type === 'string' ? req.body.type : '';
    const itemId = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!['course', 'batch'].includes(itemType) || !mongoose.isValidObjectId(itemId)) {
        return res.status(400).json({ error: 'Choose a valid course or batch to enroll in.' });
    }

    try {
        const Resource = itemType === 'course' ? Course : Batch;
        const resource = await Resource.findById(itemId).lean();
        if (!resource) {
            return res.status(404).json({ error: 'That course or batch is no longer available.' });
        }

        if (itemType === 'course') {
            const tuitionRequest = await Register.findOne({
                _id: req.auth.userId,
                role: 'student',
                tuitionCourseIds: resource._id
            }).select('tuitionRequestStatus').lean();
            if (tuitionRequest) {
                if (tuitionRequest.tuitionRequestStatus !== 'approved') {
                    return res.status(403).json({
                        error: tuitionRequest.tuitionRequestStatus === 'rejected'
                            ? 'Your tuition request for this course was rejected.'
                            : 'Wait for an administrator to approve your tuition request before enrolling in this course.'
                    });
                }
                return res.status(403).json({
                    error: 'This course is part of your approved tuition request. Pay the combined balance in Fees and payments from your student panel.'
                });
            }
        }

        const feeField = itemType === 'course' ? 'course_fee' : 'batch_fee';
        const fee = Number(resource[feeField] ?? 0);
        if (!Number.isFinite(fee) || fee < 0) {
            return res.status(400).json({ error: `The ${itemType} fee is invalid. Contact the administrator.` });
        }

        const existingEnrollment = await Enrollment.findOne({
            studentId: req.auth.userId,
            itemType,
            itemId: resource._id
        });
        if (existingEnrollment) {
            return res.status(409).json({ error: `You are already enrolled in this ${itemType}.` });
        }

        if (fee > 0) {
            const paymentMethod = req.body?.paymentMethod || 'upi';
            if (!['upi', 'cash'].includes(paymentMethod)) {
                return res.status(400).json({ error: 'Choose UPI or cash as the payment method.' });
            }

            const submittedUtr = typeof req.body?.utr === 'string' ? req.body.utr.trim().toUpperCase() : '';
            const amountInput = req.body?.amount;
            const amountText = typeof amountInput === 'number' || (typeof amountInput === 'string' && amountInput.trim() !== '')
                ? String(amountInput).trim()
                : '';
            const amount = amountText ? Number(amountText) : NaN;
            const existingPending = await CoursePayment.findOne({
                studentId: req.auth.userId,
                itemType,
                [itemType === 'course' ? 'courseId' : 'batchId']: resource._id,
                status: 'pending'
            });
            if (existingPending) {
                return res.status(409).json({ error: `Your payment is already waiting for administrator verification for this ${itemType}.` });
            }
            const verifiedPayments = await CoursePayment.find({
                studentId: req.auth.userId,
                itemType,
                [itemType === 'course' ? 'courseId' : 'batchId']: resource._id,
                status: 'verified'
            }).select('amount').lean();
            const paidAmount = verifiedPayments.reduce((total, payment) => total + payment.amount, 0);
            const amountDue = Math.max(0, Math.round((fee - paidAmount) * 100) / 100);
            if (amountDue <= 0) {
                return res.status(409).json({ error: `This ${itemType} has already been paid. Refresh your enrollment status.` });
            }
            if (paymentMethod === 'upi' && !/^[A-Z0-9/-]{6,80}$/.test(submittedUtr)) {
                return res.status(400).json({ error: 'Enter a valid UPI transaction reference after paying the course fee.' });
            }
            if (!Number.isFinite(amount) || !/^\d+(?:\.\d{1,2})?$/.test(amountText) || amount <= 0
                || Math.round(amount * 100) > Math.round(amountDue * 100)
                || (paymentMethod === 'upi' && Math.round(amount * 100) !== Math.round(amountDue * 100))) {
                return res.status(409).json({
                    error: paymentMethod === 'cash'
                        ? `Enter a cash installment no greater than the remaining ${itemType} balance of ₹${amountDue}.`
                        : `The ${itemType} balance changed. Refresh and make sure you pay the remaining amount.`
                });
            }
            if (paymentMethod === 'upi') {
                const vpa = process.env.UPI_VPA?.trim() || '';
                if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(vpa)) {
                    return res.status(503).json({ error: 'UPI payments are not configured. Contact the administrator.' });
                }
            }
            // A private reference keeps the existing unique UTR index valid for cash records.
            const payment = await CoursePayment.create({
                studentId: req.auth.userId,
                itemType,
                [itemType === 'course' ? 'courseId' : 'batchId']: resource._id,
                amount,
                totalAmount: fee,
                paymentMethod,
                utr: paymentMethod === 'upi' ? submittedUtr : `CASH-${new mongoose.Types.ObjectId().toString()}`
            });
            const paymentResponse = payment.toObject();
            if (paymentMethod === 'cash') paymentResponse.utr = '';
            void sendAdminPushNotification({
                title: `${itemType === 'course' ? 'Course' : 'Batch'} payment awaiting review`,
                body: `${paymentMethod === 'cash' ? 'Cash payment' : 'UPI payment'} from ${req.auth.username} for "${itemType === 'course' ? resource.course_name : resource.batch_name}" (₹${amount.toLocaleString('en-IN')}).`,
                url: '/admin?tab=notifications',
                tag: `course-payment-${payment._id}`
            });
            return res.status(201).json({
                message: paymentMethod === 'cash'
                    ? `Cash payment recorded. The owner will enable your ${itemType} enrollment after confirming receipt.`
                    : `Payment reference submitted. Enrollment will be enabled after an administrator verifies the ${itemType} payment.`,
                payment: paymentResponse
            });
        }

        const enrollment = await Enrollment.create({
            studentId: req.auth.userId,
            itemType,
            itemId: resource._id
        });
        return res.status(201).json({ message: `Enrolled in ${itemType} successfully.`, enrollment });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'You are already enrolled, or this payment reference was already submitted.' });
        }
        console.error('Could not save student enrollment:', error);
        return res.status(500).json({ error: 'Could not save your enrollment. Please try again.' });
    }
}

async function getPendingCoursePayments(req, res) {
    try {
        const payments = await CoursePayment.find({ status: 'pending' })
            .populate('studentId', 'username email')
            .populate('courseId', 'course_name')
            .populate('batchId', 'batch_name')
            .sort({ submittedAt: 1 })
            .lean();
        const studentIds = [...new Set(payments.map((payment) => payment.studentId?._id?.toString()).filter(Boolean))];
        const verifiedPayments = await CoursePayment.find({ studentId: { $in: studentIds }, status: 'verified' })
            .select('studentId itemType courseId batchId amount')
            .lean();
        const getItemId = (payment) => (
            payment.itemType === 'course'
                ? payment.courseId?._id || payment.courseId
                : payment.batchId?._id || payment.batchId
        );
        const getItemKey = (payment) => `${payment.studentId?._id || payment.studentId}:${payment.itemType}:${getItemId(payment)}`;
        const paidByItem = new Map();
        verifiedPayments.forEach((payment) => {
            const key = getItemKey(payment);
            paidByItem.set(key, (paidByItem.get(key) || 0) + payment.amount);
        });
        const pendingByItem = new Map();
        payments.forEach((payment) => {
            const key = getItemKey(payment);
            pendingByItem.set(key, (pendingByItem.get(key) || 0) + payment.amount);
        });
        return res.json(payments.map((payment) => ({
            id: payment._id,
            username: payment.studentId?.username || 'Unknown student',
            email: payment.studentId?.email || '',
            itemType: payment.itemType,
            itemName: payment.itemType === 'course'
                ? payment.courseId?.course_name || 'Unavailable course'
                : payment.batchId?.batch_name || 'Unavailable batch',
            amount: payment.amount,
            totalAmount: payment.totalAmount ?? payment.amount,
            paidAmount: paidByItem.get(getItemKey(payment)) || 0,
            balanceBeforePayment: Math.max(0, Math.round((
                (payment.totalAmount ?? payment.amount) - (paidByItem.get(getItemKey(payment)) || 0)
            ) * 100) / 100),
            remainingAmount: Math.max(0, Math.round((
                (payment.totalAmount ?? payment.amount)
                - (paidByItem.get(getItemKey(payment)) || 0)
                - ((pendingByItem.get(getItemKey(payment)) || 0) - payment.amount)
            ) * 100) / 100),
            paymentMethod: payment.paymentMethod || 'upi',
            utr: payment.paymentMethod === 'cash' ? '' : payment.utr,
            submittedAt: payment.submittedAt
        })));
    } catch (error) {
        console.error('Could not load pending course payments:', error);
        return res.status(500).json({ error: 'Could not load pending course payments.' });
    }
}

async function getConfirmedCashCoursePayments(req, res) {
    try {
        const cashPayments = await CoursePayment.find({ paymentMethod: 'cash', status: 'verified' })
            .populate('studentId', 'username email')
            .populate('courseId', 'course_name')
            .populate('batchId', 'batch_name')
            .sort({ reviewedAt: -1, submittedAt: -1 })
            .lean();
        const studentIds = [...new Set(cashPayments
            .map((payment) => payment.studentId?._id?.toString())
            .filter(Boolean))];
        const verifiedPayments = studentIds.length
            ? await CoursePayment.find({ studentId: { $in: studentIds }, status: 'verified' })
                .select('studentId itemType courseId batchId amount')
                .lean()
            : [];
        const getItemId = (payment) => (
            payment.itemType === 'course'
                ? payment.courseId?._id || payment.courseId
                : payment.batchId?._id || payment.batchId
        );
        const getItemKey = (payment) => `${payment.studentId?._id || payment.studentId}:${payment.itemType}:${getItemId(payment)}`;
        const paidByItem = new Map();
        verifiedPayments.forEach((payment) => {
            const key = getItemKey(payment);
            paidByItem.set(key, (paidByItem.get(key) || 0) + payment.amount);
        });

        return res.json(cashPayments.map((payment) => {
            const totalAmount = payment.totalAmount ?? payment.amount;
            const totalPaid = paidByItem.get(getItemKey(payment)) || payment.amount;
            return {
                id: payment._id,
                username: payment.studentId?.username || 'Unknown student',
                email: payment.studentId?.email || '',
                itemType: payment.itemType,
                itemName: payment.itemType === 'course'
                    ? payment.courseId?.course_name || 'Unavailable course'
                    : payment.batchId?.batch_name || 'Unavailable batch',
                installmentAmount: payment.amount,
                totalAmount,
                totalPaid,
                remainingAmount: Math.max(0, Math.round((totalAmount - totalPaid) * 100) / 100),
                reviewedAt: payment.reviewedAt || payment.submittedAt
            };
        }));
    } catch (error) {
        console.error('Could not load confirmed cash course payments:', error);
        return res.status(500).json({ error: 'Could not load confirmed cash course payments.' });
    }
}

async function reviewCoursePayment(req, res) {
    const { paymentId } = req.params;
    if (!mongoose.isValidObjectId(paymentId)) return res.status(400).json({ error: 'Invalid payment ID.' });

    const action = req.body?.action;
    if (!['approve', 'reject'].includes(action)) {
        return res.status(400).json({ error: 'Choose whether to approve or reject the payment.' });
    }

    try {
        const payment = await CoursePayment.findOne({ _id: paymentId, status: 'pending' }).lean();
        if (!payment) {
            const existingPayment = await CoursePayment.findById(paymentId).select('status').lean();
            return existingPayment
                ? res.status(409).json({ error: 'This course payment has already been reviewed.' })
                : res.status(404).json({ error: 'Course payment not found.' });
        }

        const itemId = payment.itemType === 'course' ? payment.courseId : payment.batchId;
        const itemField = payment.itemType === 'course' ? 'courseId' : 'batchId';
        const paymentScope = {
            studentId: payment.studentId,
            itemType: payment.itemType,
            [itemField]: itemId
        };
        const [verifiedPayments, otherPendingPayments] = action === 'approve'
            ? await Promise.all([
                CoursePayment.find({ ...paymentScope, status: 'verified' }).select('amount').lean(),
                CoursePayment.find({
                    ...paymentScope,
                    _id: { $ne: payment._id },
                    status: 'pending'
                }).select('amount').lean()
            ])
            : [[], []];
        const amountAlreadyPaid = verifiedPayments.reduce((total, entry) => total + entry.amount, 0);
        const amountReservedByOthers = otherPendingPayments.reduce((total, entry) => total + entry.amount, 0);
        const totalAmount = payment.totalAmount ?? payment.amount;
        let receivedAmount = payment.amount;

        if (action === 'approve' && payment.paymentMethod === 'cash' && req.body?.amount !== undefined) {
            const amountInput = req.body.amount;
            const amountText = typeof amountInput === 'number' || (typeof amountInput === 'string' && amountInput.trim() !== '')
                ? String(amountInput).trim()
                : '';
            receivedAmount = amountText ? Number(amountText) : NaN;
            if (!Number.isFinite(receivedAmount) || receivedAmount <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amountText)) {
                return res.status(400).json({ error: 'Enter the actual cash amount received, with up to two decimal places.' });
            }
        }

        const maximumReceivable = Math.max(0, Math.round((
            totalAmount - amountAlreadyPaid - amountReservedByOthers
        ) * 100) / 100);
        if (action === 'approve' && (
            receivedAmount <= 0 || Math.round(receivedAmount * 100) > Math.round(maximumReceivable * 100)
        )) {
            return res.status(409).json({
                error: `The confirmed amount cannot exceed the remaining payment balance of ₹${maximumReceivable}.`
            });
        }

        const paymentUpdate = {
            status: action === 'approve' ? 'verified' : 'rejected',
            reviewedAt: new Date(),
            reviewedBy: req.auth.userId
        };
        if (action === 'approve' && payment.paymentMethod === 'cash') {
            paymentUpdate.amount = receivedAmount;
        }
        const updatedPayment = await CoursePayment.findOneAndUpdate(
            { _id: payment._id, status: 'pending' },
            { $set: paymentUpdate },
            { returnDocument: 'after', runValidators: true }
        );
        if (!updatedPayment) {
            return res.status(409).json({ error: 'This course payment was reviewed by another administrator.' });
        }

        try {
            const totalPaidAfterReview = amountAlreadyPaid + receivedAmount;
            if (action === 'approve' && totalPaidAfterReview >= totalAmount) {
                await Enrollment.findOneAndUpdate(
                    {
                        studentId: payment.studentId,
                        itemType: payment.itemType,
                        itemId: payment.itemType === 'course' ? payment.courseId : payment.batchId
                    },
                    {
                        $setOnInsert: {
                            studentId: payment.studentId,
                            itemType: payment.itemType,
                            itemId: payment.itemType === 'course' ? payment.courseId : payment.batchId,
                            coursePaymentId: payment._id
                        }
                    },
                    { upsert: true, returnDocument: 'after', runValidators: true }
                );
            } else {
                await Enrollment.deleteOne({ coursePaymentId: payment._id });
            }
        } catch (error) {
            await CoursePayment.updateOne(
                { _id: payment._id, status: action === 'approve' ? 'verified' : 'rejected' },
                { $set: { status: 'pending', reviewedAt: null, reviewedBy: null, amount: payment.amount } }
            );
            throw error;
        }

        const remainingAmount = Math.max(0, Math.round((totalAmount - amountAlreadyPaid - receivedAmount) * 100) / 100);
        return res.json({
            message: action === 'approve'
                ? payment.paymentMethod === 'cash'
                    ? remainingAmount > 0
                        ? `Cash installment of ₹${receivedAmount} confirmed. ₹${remainingAmount} remains before enrollment.`
                        : `Cash receipt confirmed and ${payment.itemType} enrollment enabled.`
                    : `${payment.itemType === 'course' ? 'Course' : 'Batch'} payment verified and enrollment enabled.`
                : `${payment.itemType === 'course' ? 'Course' : 'Batch'} payment rejected.`
        });
    } catch (error) {
        console.error('Could not review course payment:', error);
        return res.status(500).json({ error: 'Could not review the course payment.' });
    }
}

module.exports = {
    getMyEnrollments,
    getStudentEnrollmentOverview,
    enroll,
    getPendingCoursePayments,
    getConfirmedCashCoursePayments,
    reviewCoursePayment
};
