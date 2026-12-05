const { randomUUID } = require('node:crypto');
const Register = require('../models/register');
const {
    deletePrivateFile,
    findPrivateFile,
    isValidFileId,
    openPrivateFileDownload,
    uploadPrivateFile
} = require('../services/gridFsStorage');

const PROFILE_PHOTO_MAX_BYTES = 4 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = Object.freeze({
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
});

function isProfilePhotoFile(file, userId) {
    return file?.metadata?.kind === 'student-profile-photo'
        && String(file.metadata.ownerId) === String(userId)
        && Object.hasOwn(PROFILE_PHOTO_TYPES, file.metadata.contentType)
        && file.length > 0
        && file.length <= PROFILE_PHOTO_MAX_BYTES;
}

function imageMatchesContentType(buffer, contentType) {
    if (!Buffer.isBuffer(buffer)) return false;
    if (contentType === 'image/jpeg') {
        return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (contentType === 'image/png') {
        return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (contentType === 'image/webp') {
        return buffer.length >= 12
            && buffer.toString('ascii', 0, 4) === 'RIFF'
            && buffer.toString('ascii', 8, 12) === 'WEBP';
    }
    return false;
}

async function getMyProfilePhoto(req, res) {
    try {
        const student = await Register.findOne({ _id: req.auth.userId, role: 'student' })
            .select('username profilePhoto')
            .lean();
        if (!student) return res.status(404).json({ error: 'Student account not found.' });

        let photo = null;
        if (student.profilePhoto?.fileId && isValidFileId(student.profilePhoto.fileId)) {
            const file = await findPrivateFile(student.profilePhoto.fileId);
            if (!file || !isProfilePhotoFile(file, req.auth.userId)) {
                return res.status(503).json({ error: 'Your saved profile photo is unavailable.' });
            }
            photo = {
                fileId: student.profilePhoto.fileId,
                contentType: student.profilePhoto.contentType,
                size: student.profilePhoto.size,
                uploadedAt: student.profilePhoto.uploadedAt
            };
        }
        return res.json({ username: student.username, photo });
    } catch (error) {
        console.error('Could not load student profile photo:', error);
        return res.status(503).json({ error: error.message || 'Could not load your profile photo.' });
    }
}

async function getMyProfilePhotoFile(req, res) {
    try {
        const student = await Register.findOne({ _id: req.auth.userId, role: 'student' })
            .select('profilePhoto')
            .lean();
        if (!student) return res.status(404).json({ error: 'Student account not found.' });
        const fileId = student.profilePhoto?.fileId;
        if (!isValidFileId(fileId)) return res.status(404).json({ error: 'No profile photo was found.' });

        const file = await findPrivateFile(fileId);
        if (!file || !isProfilePhotoFile(file, req.auth.userId)) {
            return res.status(404).json({ error: 'Your profile photo could not be found.' });
        }

        res.setHeader('Content-Type', file.metadata.contentType);
        res.setHeader('Content-Length', file.length);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const download = openPrivateFileDownload(fileId);
        download.once('error', (error) => {
            console.error('Could not stream student profile photo:', error);
            if (res.headersSent) res.destroy(error);
            else res.status(503).json({ error: 'Could not load your profile photo.' });
        });
        download.pipe(res);
    } catch (error) {
        console.error('Could not load student profile photo:', error);
        return res.status(503).json({ error: error.message || 'Could not load your profile photo.' });
    }
}

async function saveProfilePhoto(req, res) {
    const contentType = typeof req.get('content-type') === 'string'
        ? req.get('content-type').split(';')[0].trim().toLowerCase()
        : '';
    const extension = PROFILE_PHOTO_TYPES[contentType];
    const buffer = req.body;
    if (!extension
        || !Buffer.isBuffer(buffer)
        || buffer.length <= 0
        || buffer.length > PROFILE_PHOTO_MAX_BYTES
        || !imageMatchesContentType(buffer, contentType)) {
        return res.status(400).json({ error: 'Choose a valid JPEG, PNG, or WebP photo up to 4 MB.' });
    }

    let fileId;
    let photoSavedToProfile = false;
    try {
        fileId = await uploadPrivateFile({
            buffer,
            filename: `student-profile-${randomUUID()}.${extension}`,
            contentType,
            metadata: {
                kind: 'student-profile-photo',
                ownerId: String(req.auth.userId)
            }
        });
        const photo = {
            fileId,
            contentType,
            size: buffer.length,
            uploadedAt: new Date()
        };
        const student = await Register.findOneAndUpdate(
            { _id: req.auth.userId, role: 'student' },
            { $set: { profilePhoto: photo } },
            { returnDocument: 'before', runValidators: true }
        ).select('profilePhoto');
        if (!student) {
            await deletePrivateFile(fileId);
            return res.status(404).json({ error: 'Student account not found.' });
        }
        photoSavedToProfile = true;

        let message = 'Profile photo updated.';
        const previousFileId = student.profilePhoto?.fileId;
        if (previousFileId && isValidFileId(previousFileId)) {
            try {
                await deletePrivateFile(previousFileId);
            } catch (error) {
                console.error('Could not remove the previous student profile photo:', error);
                message = 'Profile photo updated, but the previous photo could not be removed.';
            }
        }
        return res.json({
            message,
            photo: { fileId, contentType, size: buffer.length, uploadedAt: photo.uploadedAt }
        });
    } catch (error) {
        if (fileId && !photoSavedToProfile) {
            try {
                await deletePrivateFile(fileId);
            } catch (cleanupError) {
                console.error('Could not remove an incomplete student profile photo upload:', cleanupError);
            }
        }
        console.error('Could not save student profile photo:', error);
        return res.status(503).json({ error: error.message || 'Could not save your profile photo.' });
    }
}

async function deleteProfilePhoto(req, res) {
    try {
        const student = await Register.findOne({ _id: req.auth.userId, role: 'student' })
            .select('profilePhoto')
            .lean();
        if (!student) return res.status(404).json({ error: 'Student account not found.' });
        if (!student.profilePhoto?.fileId) return res.json({ message: 'No profile photo to remove.' });
        if (!isValidFileId(student.profilePhoto.fileId)) {
            return res.status(409).json({ error: 'The saved profile photo reference is invalid.' });
        }

        await deletePrivateFile(student.profilePhoto.fileId);
        await Register.updateOne(
            { _id: req.auth.userId, role: 'student', 'profilePhoto.fileId': student.profilePhoto.fileId },
            { $unset: { profilePhoto: 1 } }
        );
        return res.json({ message: 'Profile photo removed.' });
    } catch (error) {
        console.error('Could not remove student profile photo:', error);
        return res.status(503).json({ error: error.message || 'Could not remove your profile photo.' });
    }
}

module.exports = {
    getMyProfilePhoto,
    getMyProfilePhotoFile,
    saveProfilePhoto,
    deleteProfilePhoto
};
