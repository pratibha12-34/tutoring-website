const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[1-9]\d{7,14}$/;
const RESUME_MAX_BYTES = 10 * 1024 * 1024;
const MIME_TYPE_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;

function cleanResumeFileName(value) {
    return typeof value === 'string'
        ? value.replace(/[\\/]/g, '_').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 160)
        : '';
}

function readSalary(value, fieldName, optional = false) {
    const text = typeof value === 'number' || typeof value === 'string'
        ? String(value).trim()
        : '';
    if (optional && !text) return { value: null };
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
        return { error: `${fieldName} must be a non-negative amount with up to two decimal places.` };
    }

    const amount = Number(text);
    if (!Number.isFinite(amount) || amount > 1000000000 || (!optional && amount <= 0)) {
        return { error: `${fieldName} must be greater than zero and no more than ₹1,000,000,000.` };
    }
    return { value: amount };
}

function validateResumeUpload(body) {
    const contentType = typeof body?.contentType === 'string' && body.contentType.trim()
        ? body.contentType.trim().toLowerCase()
        : 'application/octet-stream';
    const fileName = cleanResumeFileName(body?.fileName);
    const size = Number(body?.size);
    if (contentType.length > 150 || !MIME_TYPE_PATTERN.test(contentType) || !fileName
        || !Number.isSafeInteger(size) || size <= 0 || size > RESUME_MAX_BYTES) {
        return { error: 'Upload a file with a valid name and type up to 10 MB.' };
    }
    return { value: { contentType, fileName, size } };
}

function validateTeacherApplication(body, identity = {}) {
    const name = typeof (identity.name ?? body?.name) === 'string' ? (identity.name ?? body.name).trim() : '';
    const email = typeof (identity.email ?? body?.email) === 'string'
        ? (identity.email ?? body.email).trim().toLowerCase()
        : '';
    const phone = typeof (identity.phone ?? body?.phone) === 'string'
        ? (identity.phone ?? body.phone).trim().replace(/[\s()-]/g, '')
        : '';
    const username = typeof identity.username === 'string' ? identity.username.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const language = typeof body?.language === 'string' ? body.language.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (name.length < 2 || name.length > 100) return { error: 'Enter your full name using 2 to 100 characters.' };
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) return { error: 'Enter a valid email address.' };
    if (!PHONE_PATTERN.test(phone)) return { error: 'Enter a valid phone number with 8 to 15 digits.' };
    if (!subject || subject.length > 100) return { error: 'Enter the subject you teach (up to 100 characters).' };
    if (!language || language.length > 80) return { error: 'Enter the language you teach in (up to 80 characters).' };
    if (message.length > 2000) return { error: 'Your message must be 2,000 characters or fewer.' };

    const currentSalary = readSalary(body?.currentSalary, 'Current salary', true);
    if (currentSalary.error) return currentSalary;
    const expectedSalary = readSalary(body?.expectedSalary, 'Expected salary');
    if (expectedSalary.error) return expectedSalary;

    const resumeValidation = validateResumeUpload(body?.resume);
    if (resumeValidation.error) return resumeValidation;
    const { fileName, contentType, size } = resumeValidation.value;
    const objectKey = typeof body.resume?.objectKey === 'string' ? body.resume.objectKey : '';
    if (!/^teacher-applications\/resumes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(objectKey)) {
        return { error: 'Upload your resume again before submitting the application.' };
    }

    return {
        value: {
            name,
            email,
            phone,
            ...(username ? { username } : {}),
            subject,
            language,
            message,
            currentSalary: currentSalary.value,
            expectedSalary: expectedSalary.value,
            resume: { objectKey, fileName, contentType, size }
        }
    };
}

module.exports = {
    RESUME_MAX_BYTES,
    cleanResumeFileName,
    validateResumeUpload,
    validateTeacherApplication
};
