const {
    deletePrivateFile,
    findPrivateFile,
    isValidFileId
} = require('./gridFsStorage');

async function verifyTeacherResume(resume) {
    if (!isValidFileId(resume.fileId)) return false;
    const file = await findPrivateFile(resume.fileId);
    return Boolean(file
        && file.metadata?.kind === 'teacher-resume'
        && file.filename === resume.fileName
        && file.metadata.contentType === resume.contentType
        && Number(file.length) === resume.size);
}

async function deleteTeacherResume(fileId) {
    if (!isValidFileId(fileId)) {
        throw new Error('The saved teacher resume reference is invalid.');
    }
    await deletePrivateFile(fileId);
}

module.exports = {
    deleteTeacherResume,
    verifyTeacherResume
};
