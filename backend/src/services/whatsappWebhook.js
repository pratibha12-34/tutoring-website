const mongoose = require('mongoose');
const crypto = require('crypto');
const TeacherApplication = require('../models/teacherApplication');
const { reviewCoursePayment } = require('../controllers/enrollmentController');
const { reviewStudentPayment, reviewTuitionRequest } = require('../controllers/studentFeeController');
const { reviewTeacherApplication } = require('../controllers/teacherApplicationController');

function normalizePhone(value) {
    return String(value || '').replace(/\D/g, '');
}

async function invokeAdminReview(controller, params, body) {
    const adminId = process.env.WHATSAPP_ADMIN_USER_ID?.trim();
    if (!mongoose.isValidObjectId(adminId)) {
        return { error: 'WHATSAPP_ADMIN_USER_ID is not configured.' };
    }

    return new Promise((resolve) => {
        let statusCode = 200;
        const res = {
            status(code) {
                statusCode = code;
                return this;
            },
            json(payload) {
                if (statusCode >= 400) resolve({ error: payload?.error || 'The WhatsApp review could not be completed.' });
                else resolve({ message: payload?.message || 'Request reviewed successfully.' });
                return this;
            }
        };
        Promise.resolve(controller({
            params,
            body,
            auth: { userId: adminId, role: 'admin' }
        }, res)).catch((error) => {
            resolve({ error: error instanceof Error ? error.message : 'The WhatsApp review could not be completed.' });
        });
    });
}

async function sendWhatsAppText(phone, text) {
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || 'v23.0';
    if (!accessToken || !phoneNumberId) return false;

    try {
        const response = await fetch(
            `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    recipient_type: 'individual',
                    to: phone,
                    type: 'text',
                    text: { body: String(text).slice(0, 900) }
                }),
                signal: AbortSignal.timeout(10000)
            }
        );
        return response.ok;
    } catch (error) {
        console.error('Could not send WhatsApp confirmation:', error.message);
        return false;
    }
}

async function reviewCoursePaymentById(paymentId, action) {
    if (!mongoose.isValidObjectId(paymentId)) return { error: 'Invalid course payment ID.' };
    return invokeAdminReview(reviewCoursePayment, { paymentId }, { action });
}

async function reviewStudentPaymentById(paymentId, action) {
    if (!mongoose.isValidObjectId(paymentId)) return { error: 'Invalid student payment ID.' };
    return invokeAdminReview(reviewStudentPayment, { paymentId }, { action });
}

async function reviewTuitionRequestById(studentId, action) {
    if (!mongoose.isValidObjectId(studentId)) return { error: 'Invalid tuition request ID.' };
    return invokeAdminReview(reviewTuitionRequest, { studentId }, { action });
}

async function reviewTeacherApplicationById(applicationId, action) {
    if (!mongoose.isValidObjectId(applicationId)) return { error: 'Invalid teacher application ID.' };
    const application = await TeacherApplication.findOne({ _id: applicationId, status: 'pending' }).lean();
    if (!application) return { error: 'Teacher application is missing or already reviewed.' };
    const body = action === 'approve'
        ? { action: 'accept', salary: application.expectedSalary }
        : { action: 'reject' };
    return invokeAdminReview(reviewTeacherApplication, { applicationId }, body);
}

async function handleWhatsAppAction(body) {
    const text = String(body || '').trim();
    const match = text.match(/^(APPROVE|REJECT)\s+(COURSE|STUDENT|TUITION|TEACHER)\s+([a-zA-Z0-9]+)$/i);
    if (!match) return { error: 'Use: APPROVE or REJECT, followed by COURSE, STUDENT, TUITION, or TEACHER and the request ID.' };

    const action = match[1].toUpperCase() === 'APPROVE' ? 'approve' : 'reject';
    const type = match[2].toLowerCase();
    const id = match[3];

    if (type === 'course') return reviewCoursePaymentById(id, action);
    if (type === 'student') return reviewStudentPaymentById(id, action);
    if (type === 'tuition') return reviewTuitionRequestById(id, action);
    return reviewTeacherApplicationById(id, action);
}

async function handleWhatsAppWebhook(req, res) {
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
    if (appSecret) {
        const signature = req.headers['x-hub-signature-256'];
        if (!signature?.startsWith('sha256=')) return res.sendStatus(403);
        const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(req.rawBody || Buffer.from(JSON.stringify(req.body))).digest('hex')}`;
        const signatureBuffer = Buffer.from(signature);
        const expectedBuffer = Buffer.from(expected);
        if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
            return res.sendStatus(403);
        }
    }

    const adminPhone = normalizePhone(process.env.WHATSAPP_ADMIN_PHONE);
    const adminUserId = process.env.WHATSAPP_ADMIN_USER_ID?.trim();
    if (!mongoose.isValidObjectId(adminUserId)) {
        return res.status(503).json({ error: 'WHATSAPP_ADMIN_USER_ID is not configured.' });
    }

    const entries = req.body?.entry || [];
    for (const entry of entries) {
        for (const change of entry.changes || []) {
            for (const message of change.value?.messages || []) {
                const sender = normalizePhone(message.from);
                if (!adminPhone || sender !== normalizePhone(adminPhone)) continue;

                const buttonId = message.interactive?.button_reply?.id;
                const text = message.text?.body || buttonId || '';
                const result = await handleWhatsAppAction(text);
                await sendWhatsAppText(message.from, result.error ? `Could not review: ${result.error}` : `Done: ${result.message}`);
            }
        }
    }
    return res.sendStatus(200);
}

function verifyWhatsAppWebhook(req, res) {
    const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
    if (!verifyToken) return res.status(503).send('WhatsApp webhook verification is not configured.');
    if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === verifyToken) {
        return res.status(200).send(req.query['hub.challenge']);
    }
    return res.sendStatus(403);
}

module.exports = { handleWhatsAppWebhook, verifyWhatsAppWebhook };
