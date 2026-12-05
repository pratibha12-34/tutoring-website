const { randomUUID } = require('node:crypto');
const { getStudentProfileBucket } = require('./firebaseStorage');

function isValidResumeObjectKey(objectKey) {
    return typeof objectKey === 'string'
        && /^teacher-applications\/resumes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(objectKey);
}

async function createTeacherResumeUploadUrl(resume) {
    const objectKey = `teacher-applications/resumes/${randomUUID()}`;
    const [uploadUrl] = await getStudentProfileBucket().file(objectKey).getSignedUrl({
        action: 'write',
        expires: Date.now() + 15 * 60 * 1000,
        contentType: resume.contentType,
        queryParams: { ifGenerationMatch: '0' }
    });
    return { objectKey, uploadUrl };
}

async function verifyTeacherResume(resume) {
    if (!isValidResumeObjectKey(resume.objectKey)) return false;
    const [metadata] = await getStudentProfileBucket().file(resume.objectKey).getMetadata();
    return Number(metadata.size) === resume.size && metadata.contentType === resume.contentType;
}

async function deleteTeacherResume(objectKey) {
    if (!isValidResumeObjectKey(objectKey)) {
        throw new Error('The saved teacher resume reference is invalid.');
    }
    await getStudentProfileBucket().file(objectKey).delete({ ignoreNotFound: true });
}

async function createTeacherResumeDownloadUrl(objectKey, fileName) {
    if (!isValidResumeObjectKey(objectKey)) {
        throw new Error('The saved teacher resume reference is invalid.');
    }
    const [url] = await getStudentProfileBucket().file(objectKey).getSignedUrl({
        action: 'read',
        expires: Date.now() + 60 * 60 * 1000,
        responseType: 'application/octet-stream',
        responseDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
    });
    return url;
}

module.exports = {
    createTeacherResumeDownloadUrl,
    createTeacherResumeUploadUrl,
    deleteTeacherResume,
    isValidResumeObjectKey,
    verifyTeacherResume
};
