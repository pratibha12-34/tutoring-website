const { randomUUID } = require('node:crypto');
const Register = require('../models/register');
const { getStudentProfileBucket } = require('../services/firebaseStorage');

const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = Object.freeze({
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
});

function isValidProfilePhotoKey(key, userId) {
    const prefix = `student-profiles/${userId}/`;
    const fileName = typeof key === 'string' && key.startsWith(prefix) ? key.slice(prefix.length) : '';
    return /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(fileName);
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
        if (student.profilePhoto?.objectKey && isValidProfilePhotoKey(student.profilePhoto.objectKey, req.auth.userId)) {
            const bucket = getStudentProfileBucket();
            const [url] = await bucket.file(student.profilePhoto.objectKey).getSignedUrl({
                action: 'read',
                expires: Date.now() + 60 * 60 * 1000
            });
            photo = {
                url,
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
        return res.status(400).json({ error: 'Choose a valid JPEG, PNG, or WebP photo up to 5 MB.' });
    }

    let photoFile;
    let photoSavedToProfile = false;
    try {
        const bucket = getStudentProfileBucket();
        const objectKey = `student-profiles/${req.auth.userId}/${randomUUID()}.${extension}`;
        photoFile = bucket.file(objectKey);
        await photoFile.save(buffer, {
            resumable: false,
            metadata: {
                contentType,
                cacheControl: 'private, max-age=3600'
            }
        });

        const [url] = await photoFile.getSignedUrl({
            action: 'read',
            expires: Date.now() + 60 * 60 * 1000
        });
        const photo = {
            objectKey,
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
            await photoFile.delete({ ignoreNotFound: true });
            return res.status(404).json({ error: 'Student account not found.' });
        }
        photoSavedToProfile = true;

        let message = 'Profile photo updated.';
        const previousObjectKey = student.profilePhoto?.objectKey;
        if (previousObjectKey && isValidProfilePhotoKey(previousObjectKey, req.auth.userId)) {
            try {
                await bucket.file(previousObjectKey).delete({ ignoreNotFound: true });
            } catch (error) {
                console.error('Could not remove the previous student profile photo:', error);
                message = 'Profile photo updated, but the previous photo could not be removed.';
            }
        }
        return res.json({
            message,
            photo: { url, contentType, size: buffer.length, uploadedAt: photo.uploadedAt }
        });
    } catch (error) {
        if (photoFile && !photoSavedToProfile) {
            try {
                await photoFile.delete({ ignoreNotFound: true });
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
        if (!student.profilePhoto?.objectKey) return res.json({ message: 'No profile photo to remove.' });
        if (!isValidProfilePhotoKey(student.profilePhoto.objectKey, req.auth.userId)) {
            return res.status(409).json({ error: 'The saved profile photo reference is invalid.' });
        }

        const bucket = getStudentProfileBucket();
        await bucket.file(student.profilePhoto.objectKey).delete({ ignoreNotFound: true });
        await Register.updateOne(
            { _id: req.auth.userId, role: 'student', 'profilePhoto.objectKey': student.profilePhoto.objectKey },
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
    saveProfilePhoto,
    deleteProfilePhoto
};
