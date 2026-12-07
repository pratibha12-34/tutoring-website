const bcrypt = require('bcrypt');
const { timingSafeEqual } = require('node:crypto');
const mongoose = require('mongoose');
const Register = require('../models/register');
const Course = require('../models/courses');
const TeacherApplication = require('../models/teacherApplication');
const { validateRegistration } = require('../schemas/registerSchema');
const { sendAdminWhatsAppAlert } = require('../services/whatsappNotifications');
const { deleteTeacherResume, verifyTeacherResume } = require('../services/teacherResumeStorage');
const { verifyTeacherAccountClaimToken } = require('../services/teacherAccountClaims');

function matchesAdminRegistrationCode(suppliedCode, configuredCode) {
    if (typeof suppliedCode !== 'string' || !configuredCode) {
        return false;
    }

    const supplied = Buffer.from(suppliedCode);
    const configured = Buffer.from(configuredCode);
    return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

async function discardTeacherResume(resume) {
    if (!resume?.fileId) return;
    try {
        await deleteTeacherResume(resume.fileId);
    } catch (error) {
        console.error('Could not remove an unlinked teacher resume:', error);
    }
}

async function rollbackTeacherAccountClaim(applicationId, accountId) {
    try {
        await Teacher.updateOne(
            { applicationId, accountId },
            { $unset: { accountId: 1 } }
        );
    } catch (error) {
        console.error('Could not unlink a teacher profile after a failed account claim:', error);
    }
    try {
        await TeacherApplication.updateOne(
            { _id: applicationId, accountId },
            { $unset: { accountId: 1 } }
        );
    } catch (error) {
        console.error('Could not unlink a teacher application after a failed account claim:', error);
    }
    try {
        await Register.deleteOne({ _id: accountId });
    } catch (error) {
        console.error('Could not remove a teacher account after a failed account claim:', error);
    }
}

async function registerClaimedTeacher(req, res) {
    let applicationId;
    try {
        ({ applicationId } = verifyTeacherAccountClaimToken(req.body?.token));
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }

    if (!mongoose.isValidObjectId(applicationId)) {
        return res.status(400).json({ error: 'This teacher registration link is invalid or has expired.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (username.length < 3 || username.length > 32) {
        return res.status(400).json({ error: 'Username must be between 3 and 32 characters long.' });
    }
    if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    let account;
    try {
        const application = await TeacherApplication.findOne({
            _id: applicationId,
            status: 'accepted',
            source: 'public_enquiry',
            accountId: null
        }).select('+accountId').lean();
        if (!application) {
            return res.status(409).json({ error: 'This teacher registration link is no longer available. Request a new link or contact the administrator.' });
        }

        const teacher = await Teacher.findOne({
            applicationId: application._id,
            accountId: null
        }).select('+accountId').lean();
        if (!teacher) {
            return res.status(409).json({ error: 'This approved teacher profile is already linked or unavailable. Contact the administrator.' });
        }

        if (await Register.exists({ username })) {
            return res.status(409).json({
                error: 'This username is already taken. Please choose another username.',
                field: 'username'
            });
        }
        if (await Register.exists({ email: application.email })) {
            return res.status(409).json({
                error: 'An account with this email already exists. Sign in or contact the administrator.',
                field: 'email'
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        account = await Register.create({
            username,
            email: application.email,
            passwordHash,
            role: 'teacher',
            teacherApplicationStatus: 'accepted',
            phone: application.phone
        });

        const linkedApplication = await TeacherApplication.findOneAndUpdate(
            {
                _id: application._id,
                status: 'accepted',
                source: 'public_enquiry',
                accountId: null
            },
            { $set: { accountId: account._id, username } },
            { returnDocument: 'after' }
        );
        if (!linkedApplication) {
            await rollbackTeacherAccountClaim(application._id, account._id);
            account = null;
            return res.status(409).json({ error: 'This teacher application was claimed by another registration. Request a new link or contact the administrator.' });
        }

        const linkedTeacher = await Teacher.findOneAndUpdate(
            {
                _id: teacher._id,
                applicationId: application._id,
                accountId: null
            },
            { $set: { accountId: account._id } },
            { returnDocument: 'after' }
        );
        if (!linkedTeacher) {
            await rollbackTeacherAccountClaim(application._id, account._id);
            account = null;
            return res.status(409).json({ error: 'The approved teacher profile could not be linked. Please contact the administrator.' });
        }

        return res.status(201).json({
            message: 'Your approved teacher account is ready. Sign in with your new username and password.'
        });
    } catch (error) {
        if (account) await rollbackTeacherAccountClaim(applicationId, account._id);
        if (error.code === 11000) {
            if (error.keyPattern?.username || error.keyValue?.username) {
                return res.status(409).json({
                    error: 'This username is already taken. Please choose another username.',
                    field: 'username'
                });
            }
            if (error.keyPattern?.email || error.keyValue?.email) {
                return res.status(409).json({
                    error: 'An account with this email already exists. Sign in or contact the administrator.',
                    field: 'email'
                });
            }
            return res.status(409).json({ error: 'This teacher account could not be linked. Contact the administrator.' });
        }
        console.error('Could not create an account for an approved teacher application:', error);
        return res.status(500).json({ error: 'Could not create your teacher account. Please try again.' });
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

        if (await TeacherApplication.exists({
            email,
            status: 'accepted',
            source: 'public_enquiry',
            accountId: null
        })) {
            if (role === 'teacher') await discardTeacherResume(teacherResume);
            return res.status(409).json({
                error: 'An approved teacher enquiry already uses this email. Use the approved enquiry claim option to verify your email and create your teacher account.',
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
                const teacherApplicationRecord = await TeacherApplication.create({
                    ...teacherApplication,
                    accountId: account._id,
                    source: 'account_registration'
                });
                void sendAdminWhatsAppAlert(
                    `New teacher application from ${teacherApplication.name} (${username}) for ${teacherApplication.subject}; expected salary ₹${teacherApplication.expectedSalary.toLocaleString('en-IN')}.`,
                    { actionType: 'TEACHER', actionId: teacherApplicationRecord._id.toString(), highlight: 'teacher-applications' }
                );
            } catch (error) {
                try {
                    await Register.deleteOne({ _id: account._id });
                } catch (cleanupError) {
                    console.error('Could not remove an unlinked teacher account:', cleanupError);
                }
                throw error;
            }
        }
        if (tuitionCourseIds) {
            void sendAdminWhatsAppAlert(
                `New tuition request from ${username} for ${tuitionCourseNames.join(', ') || 'selected courses'}.`,
                { actionType: 'TUITION', actionId: account._id.toString(), highlight: 'tuition-requests' }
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

module.exports = { register, registerClaimedTeacher };
