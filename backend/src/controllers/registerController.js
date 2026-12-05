const bcrypt = require('bcrypt');
const { timingSafeEqual } = require('node:crypto');
const mongoose = require('mongoose');
const Register = require('../models/register');
const Course = require('../models/courses');
const TeacherApplication = require('../models/teacherApplication');
const { validateRegistration } = require('../schemas/registerSchema');
const { sendAdminWhatsAppAlert } = require('../services/whatsappNotifications');
const { deleteTeacherResume, verifyTeacherResume } = require('../services/teacherResumeStorage');

function matchesAdminRegistrationCode(suppliedCode, configuredCode) {
    if (typeof suppliedCode !== 'string' || !configuredCode) {
        return false;
    }

    const supplied = Buffer.from(suppliedCode);
    const configured = Buffer.from(configuredCode);
    return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

async function discardTeacherResume(resume) {
    if (!resume?.objectKey) return;
    try {
        await deleteTeacherResume(resume.objectKey);
    } catch (error) {
        console.error('Could not remove an unlinked teacher resume:', error);
    }
}

async function register(req, res) {
    const validation = validateRegistration(req.body);
    if (validation.error) {
        return res.status(400).json({ error: validation.error });
    }
    const {
        username,
        email,
        password,
        role,
        tuitionClass,
        tuitionCourseIds,
        phone,
        upiVpa,
        teacherApplication
    } = validation.value;
    const teacherResume = teacherApplication?.resume;

    if (role === 'admin') {
        const configuredCode = process.env.ADMIN_REGISTRATION_CODE;
        if (!configuredCode) {
            return res.status(503).json({ error: 'Admin registration is not configured. Contact the administrator.' });
        }
        if (!matchesAdminRegistrationCode(req.body?.adminRegistrationCode, configuredCode)) {
            return res.status(403).json({ error: 'Invalid admin registration code.' });
        }
    }

    try {
        let tuitionRequest = {};
        let tuitionCourseNames = [];
        if (tuitionCourseIds) {
            if (new Set(tuitionCourseIds).size !== tuitionCourseIds.length
                || tuitionCourseIds.some((id) => !mongoose.isValidObjectId(id))) {
                return res.status(400).json({ error: 'Choose valid, unique courses for your tuition request.' });
            }
            const courses = await Course.find({ _id: { $in: tuitionCourseIds } }).select('_id course_name').lean();
            if (courses.length !== tuitionCourseIds.length) {
                return res.status(400).json({ error: 'One or more selected courses are no longer available. Refresh and try again.' });
            }
            tuitionCourseNames = courses.map((course) => course.course_name);
            tuitionRequest = {
                tuitionClass,
                tuitionCourseIds,
                tuitionRequestStatus: 'pending'
            };
        }

        const existingUsername = await Register.exists({ username });
        if (existingUsername) {
            await discardTeacherResume(teacherResume);
            return res.status(409).json({
                error: 'This username is already taken. Please choose another username.',
                field: 'username'
            });
        }
        const existingEmail = await Register.exists({ email });
        if (existingEmail) {
            await discardTeacherResume(teacherResume);
            return res.status(409).json({
                error: 'An account with this email address already exists. Please use another email address.',
                field: 'email'
            });
        }

        if (role === 'teacher') {
            let uploadedResume;
            try {
                uploadedResume = await verifyTeacherResume(teacherApplication.resume);
            } catch (error) {
                console.error('Could not verify the teacher applicant resume:', error);
                await discardTeacherResume(teacherResume);
                return res.status(503).json({ error: 'Could not verify your resume upload. Check file storage and try again.' });
            }
            if (!uploadedResume) {
                await discardTeacherResume(teacherResume);
                return res.status(400).json({ error: 'The uploaded resume does not match its file details. Please upload it again.' });
            }
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const account = await Register.create({
            username,
            email,
            passwordHash,
            role,
            ...(role === 'teacher' ? { phone, upiVpa } : {}),
            ...(role === 'teacher' ? { teacherApplicationStatus: 'pending' } : {}),
            ...tuitionRequest
        });
        if (role === 'teacher') {
            try {
                await TeacherApplication.create({
                    ...teacherApplication,
                    accountId: account._id,
                    source: 'account_registration'
                });
            } catch (error) {
                try {
                    await Register.deleteOne({ _id: account._id });
                } catch (cleanupError) {
                    console.error('Could not remove an unlinked teacher account:', cleanupError);
                }
                throw error;
            }
            void sendAdminWhatsAppAlert(
                `New teacher application from ${teacherApplication.name} (${username}) for ${teacherApplication.subject}; expected salary ₹${teacherApplication.expectedSalary.toLocaleString('en-IN')}.`
            );
        }
        if (tuitionCourseIds) {
            void sendAdminWhatsAppAlert(
                `New tuition request from ${username} for ${tuitionCourseNames.join(', ') || 'selected courses'}.`
            );
        }
        return res.status(201).json({
            message: tuitionCourseIds
                ? 'Account created. Your tuition request was sent to the administrator for review.'
                : role === 'teacher'
                    ? 'Teacher account created. Your application is pending administrator approval. Sign in to check its status.'
                : 'Account created. You can now sign in.'
        });
    } catch (err) {
        await discardTeacherResume(teacherResume);
        if (err.code === 11000) {
            if (err.keyPattern?.username || err.keyValue?.username) {
                return res.status(409).json({
                    error: 'This username is already taken. Please choose another username.',
                    field: 'username'
                });
            }
            if (err.keyPattern?.email || err.keyValue?.email) {
                return res.status(409).json({
                    error: 'An account with this email address already exists. Please use another email address.',
                    field: 'email'
                });
            }
            return res.status(409).json({ error: 'This username or email address is already in use.' });
        }

        console.error('Failed to register user:', err);
        return res.status(500).json({ error: 'Could not create your account.' });
    }
}

module.exports = { register };
