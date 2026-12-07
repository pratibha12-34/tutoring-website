const mongoose = require('mongoose');
const Register = require('../models/register');
const Teacher = require('../models/teacher');
const TeacherApplication = require('../models/teacherApplication');
const { sendAdminWhatsAppAlert } = require('../services/whatsappNotifications');
const {
    deleteTeacherResume,
    verifyTeacherResume
} = require('../services/teacherResumeStorage');
const {
    findPrivateFile,
    openPrivateFileDownload,
    uploadPrivateFile
} = require('../services/gridFsStorage');
const {
    sendTeacherAccountClaimEmail,
    verifyTeacherAccountClaimToken
} = require('../services/teacherAccountClaims');
const {
    validateResumeUpload,
    validateTeacherApplication
} = require('../schemas/teacherApplicationSchema');

async function verifyResume(resume) {
    const matches = await verifyTeacherResume(resume);
    if (matches) return true;
    await deleteTeacherResume(resume.fileId);
    return false;
}

async function restorePendingApplication(applicationId, reviewedStatus, additionalFields = {}) {
    try {
        await TeacherApplication.updateOne(
            { _id: applicationId, status: reviewedStatus },
            { $set: { status: 'pending', reviewedAt: null, reviewedBy: null, ...additionalFields } }
        );
    } catch (error) {
        console.error('Could not restore a teacher application after a failed review:', error);
    }
}

async function removeTeacherProfile(teacherId) {
    try {
        await Teacher.deleteOne({ _id: teacherId });
    } catch (error) {
        console.error('Could not remove a teacher profile after a failed application review:', error);
    }
}

async function restorePendingTeacherAccount(accountId, reviewedStatus) {
    try {
        await Register.updateOne(
            { _id: accountId, role: 'teacher', teacherApplicationStatus: reviewedStatus },
            { $set: { teacherApplicationStatus: 'pending' } }
        );
    } catch (error) {
        console.error('Could not restore a teacher account after a failed application review:', error);
    }
}

async function uploadTeacherResume(req, res) {
    if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: 'Upload a non-empty resume file.' });
    }

    let fileName;
    try {
        fileName = decodeURIComponent(req.get('x-file-name') || '');
    } catch {
        return res.status(400).json({ error: 'The resume filename is invalid.' });
    }

    const validation = validateResumeUpload({
        fileName,
        contentType: req.get('x-file-content-type'),
        size: req.body.length
    });
    if (validation.error) return res.status(400).json({ error: validation.error });

    try {
        const resume = validation.value;
        const fileId = await uploadPrivateFile({
            buffer: req.body,
            filename: resume.fileName,
            contentType: resume.contentType,
            metadata: { kind: 'teacher-resume' }
        });
        return res.status(201).json({ fileId, ...resume });
    } catch (error) {
        console.error('Could not store teacher resume:', error);
        return res.status(503).json({ error: 'Could not store the resume. Please try again.' });
    }
}

async function submitPublicTeacherApplication(req, res) {
    const validation = validateTeacherApplication(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { resume, ...applicationDetails } = validation.value;

    try {
        if (!await verifyResume(resume)) {
            return res.status(400).json({ error: 'The uploaded resume does not match its file details. Please upload it again.' });
        }
        const application = await TeacherApplication.create({
            ...applicationDetails,
            resume,
            source: 'public_enquiry'
        });
        void sendAdminWhatsAppAlert(
            `New teacher application from ${application.name} for ${application.subject}; expected salary ₹${application.expectedSalary.toLocaleString('en-IN')}.`,
            { actionType: 'TEACHER', actionId: application._id.toString(), highlight: 'teacher-applications' }
        );
        return res.status(201).json({ message: 'Your teacher application was submitted for administrator review.' });
    } catch (error) {
        console.error('Could not save a public teacher application:', error);
        return res.status(500).json({ error: 'Could not submit the teacher application. Please try again.' });
    }
}

async function requestTeacherAccountClaim(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    try {
        const applications = await TeacherApplication.find({
            email,
            status: 'accepted',
            source: 'public_enquiry',
            accountId: null
        }).select('_id name email').limit(2).lean();

        if (applications.length === 1) {
            const application = applications[0];
            const teacher = await Teacher.findOne({
                applicationId: application._id,
                accountId: null
            }).select('+accountId').lean();
            if (teacher && !await Register.exists({ email: application.email })) {
                await sendTeacherAccountClaimEmail(application);
            }
        } else if (applications.length > 1) {
            console.error('Multiple approved public teacher applications match a claim-link request.');
        }

        return res.status(202).json({
            message: 'If an approved teacher enquiry matches this email and is ready to claim, you may receive a verification link. Check your inbox and spam folder; if no link arrives, contact the administrator.'
        });
    } catch (error) {
        console.error('Could not send teacher account claim email:', error);
        return res.status(202).json({
            message: 'If an approved teacher enquiry matches this email and is ready to claim, you may receive a verification link. Check your inbox and spam folder; if no link arrives, contact the administrator.'
        });
    }
}

async function getTeacherAccountClaimDetails(req, res) {
    let applicationId;
    try {
        ({ applicationId } = verifyTeacherAccountClaimToken(req.body?.token));
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }

    try {
        const application = await TeacherApplication.findOne({
            _id: applicationId,
            status: 'accepted',
            source: 'public_enquiry',
            accountId: null
        }).select('name email').lean();
        if (!application) {
            return res.status(409).json({ error: 'This teacher registration link is no longer available. Request a new link or contact the administrator.' });
        }

        const teacher = await Teacher.exists({
            applicationId: application._id,
            accountId: null
        });
        if (!teacher) {
            return res.status(409).json({ error: 'This approved teacher profile is already linked or unavailable. Contact the administrator.' });
        }

        return res.json({ name: application.name, email: application.email });
    } catch (error) {
        console.error('Could not load teacher account claim details:', error);
        return res.status(503).json({ error: 'Could not verify this teacher registration link. Please try again.' });
    }
}

async function getAdminTeacherApplications(req, res) {
    try {
        const applications = await TeacherApplication.find({ status: 'pending' })
            .sort({ createdAt: 1 })
            .lean();
        const results = await Promise.all(applications.map(async (application) => ({
            id: application._id,
            username: application.username || '',
            source: application.source,
            name: application.name,
            email: application.email,
            phone: application.phone,
            subject: application.subject,
            language: application.language,
            message: application.message,
            currentSalary: application.currentSalary,
            expectedSalary: application.expectedSalary,
            submittedAt: application.createdAt,
            resume: {
                fileName: application.resume.fileName,
                contentType: application.resume.contentType,
                size: application.resume.size
            }
        })));
        return res.json(results);
    } catch (error) {
        console.error('Could not load teacher applications:', error);
        return res.status(503).json({ error: error.message || 'Could not load teacher applications.' });
    }
}

async function downloadAdminTeacherResume(req, res) {
    const { applicationId } = req.params;
    if (!mongoose.isValidObjectId(applicationId)) {
        return res.status(400).json({ error: 'Invalid teacher application ID.' });
    }

    try {
        const application = await TeacherApplication.findById(applicationId)
            .select('+resume.fileId')
            .lean();
        if (!application) return res.status(404).json({ error: 'Teacher application not found.' });

        const file = await findPrivateFile(application.resume.fileId);
        if (!file || file.metadata?.kind !== 'teacher-resume'
            || file.filename !== application.resume.fileName
            || file.metadata.contentType !== application.resume.contentType
            || Number(file.length) !== application.resume.size) {
            return res.status(404).json({ error: 'The teacher resume is unavailable.' });
        }

        res.set({
            'Cache-Control': 'private, no-store',
            'Content-Length': String(file.length),
            'Content-Type': 'application/octet-stream'
        });
        res.attachment(file.filename);

        const downloadStream = openPrivateFileDownload(file._id.toString());
        downloadStream.once('error', (error) => {
            console.error('Could not stream teacher resume:', error);
            if (res.headersSent) res.destroy(error);
            else res.status(503).json({ error: 'Could not download the teacher resume.' });
        });
        downloadStream.pipe(res);
    } catch (error) {
        console.error('Could not load teacher resume:', error);
        return res.status(503).json({ error: 'Could not download the teacher resume.' });
    }
}

async function getMyTeacherApplicationStatus(req, res) {
    if (req.auth.role !== 'teacher') {
        return res.status(403).json({ error: 'Only teacher accounts can view teacher application status.' });
    }
    return res.json({ status: req.auth.teacherApplicationStatus || 'accepted' });
}

async function reviewTeacherApplication(req, res) {
    const { applicationId } = req.params;
    if (!mongoose.isValidObjectId(applicationId)) return res.status(400).json({ error: 'Invalid teacher application ID.' });

    const action = req.body?.action;
    if (!['accept', 'reject'].includes(action)) {
        return res.status(400).json({ error: 'Choose whether to accept or reject this application.' });
    }

    let salary;
    if (action === 'accept') {
        const salaryInput = req.body?.salary;
        const salaryText = typeof salaryInput === 'number' || typeof salaryInput === 'string'
            ? String(salaryInput).trim()
            : '';
        salary = salaryText ? Number(salaryText) : NaN;
        if (!Number.isFinite(salary) || salary < 0 || salary > 1000000000
            || !/^\d+(?:\.\d{1,2})?$/.test(salaryText)) {
            return res.status(400).json({ error: 'Enter the agreed monthly salary with up to two decimal places.' });
        }
    }

    let createdTeacherId = null;
    try {
        const application = await TeacherApplication.findOne({ _id: applicationId, status: 'pending' })
            .select('+accountId')
            .lean();
        if (!application) {
            const existing = await TeacherApplication.findById(applicationId).select('status').lean();
            return existing
                ? res.status(409).json({ error: 'This teacher application has already been reviewed.' })
                : res.status(404).json({ error: 'Teacher application not found.' });
        }

        if (action === 'reject') {
            const rejected = await TeacherApplication.findOneAndUpdate(
                { _id: application._id, status: 'pending' },
                { $set: { status: 'rejected', reviewedAt: new Date(), reviewedBy: req.auth.userId } },
                { returnDocument: 'after' }
            );
            if (!rejected) return res.status(409).json({ error: 'This teacher application was reviewed by another administrator.' });
            if (application.accountId) {
                const accountUpdate = await Register.updateOne(
                    { _id: application.accountId, role: 'teacher', teacherApplicationStatus: 'pending' },
                    { $set: { teacherApplicationStatus: 'rejected' } }
                ).catch(async (error) => {
                    await restorePendingApplication(application._id, 'rejected');
                    await restorePendingTeacherAccount(application.accountId, 'rejected');
                    throw error;
                });
                if (!accountUpdate.matchedCount) {
                    await restorePendingApplication(application._id, 'rejected');
                    return res.status(409).json({ error: 'The teacher account changed while the application was being reviewed. Refresh and try again.' });
                }
            }
            return res.json({ message: `Teacher application from ${application.name} was rejected.` });
        }

        let account;
        if (application.accountId) {
            account = await Register.findOne({ _id: application.accountId, role: 'teacher' })
                .select('+upiVpa')
                .lean();
            if (!account) return res.status(409).json({ error: 'The applicant’s teacher account no longer exists.' });
        }

        let teacher = await Teacher.findOne({ applicationId: application._id }).select('+accountId +applicationId');
        if (!teacher) {
            teacher = await Teacher.create({
                applicationId: application._id,
                ...(application.accountId ? { accountId: application.accountId } : {}),
                name: application.name,
                subject: application.subject,
                language: application.language,
                salary,
                ...(account?.upiVpa ? { upiVpa: account.upiVpa } : {})
            });
            createdTeacherId = teacher._id;
        } else {
            teacher.salary = salary;
            await teacher.save();
        }

        const accepted = await TeacherApplication.findOneAndUpdate(
            { _id: application._id, status: 'pending' },
            { $set: { status: 'accepted', reviewedAt: new Date(), reviewedBy: req.auth.userId, teacherId: teacher._id } },
            { returnDocument: 'after' }
        );
        if (!accepted) {
            if (createdTeacherId) {
                await removeTeacherProfile(createdTeacherId);
                createdTeacherId = null;
            }
            return res.status(409).json({ error: 'This teacher application was reviewed by another administrator.' });
        }

        if (application.accountId) {
            const accountUpdate = await Register.updateOne(
                { _id: application.accountId, role: 'teacher', teacherApplicationStatus: 'pending' },
                { $set: { teacherApplicationStatus: 'accepted' } }
            ).catch(async (error) => {
                await restorePendingApplication(application._id, 'accepted', { teacherId: null });
                await restorePendingTeacherAccount(application.accountId, 'accepted');
                if (createdTeacherId) {
                    await removeTeacherProfile(createdTeacherId);
                    createdTeacherId = null;
                }
                throw error;
            });
            if (!accountUpdate.matchedCount) {
                await restorePendingApplication(application._id, 'accepted', { teacherId: null });
                if (createdTeacherId) {
                    await removeTeacherProfile(createdTeacherId);
                    createdTeacherId = null;
                }
                return res.status(409).json({ error: 'The teacher account changed while the application was being reviewed. Refresh and try again.' });
            }
        }

        return res.json({ message: `Teacher application from ${application.name} was accepted and the profile is now active.` });
    } catch (error) {
        console.error('Could not review teacher application:', error);
        if (createdTeacherId) {
            try {
                const currentApplication = await TeacherApplication.findById(applicationId).select('status').lean();
                if (currentApplication?.status !== 'accepted') {
                    await removeTeacherProfile(createdTeacherId);
                }
            } catch (cleanupError) {
                console.error('Could not verify or remove a teacher profile after a failed review:', cleanupError);
            }
        }
        return res.status(500).json({ error: 'Could not review the teacher application.' });
    }
}

module.exports = {
    downloadAdminTeacherResume,
    getAdminTeacherApplications,
    getTeacherAccountClaimDetails,
    getMyTeacherApplicationStatus,
    requestTeacherAccountClaim,
    reviewTeacherApplication,
    submitPublicTeacherApplication,
    uploadTeacherResume
};
