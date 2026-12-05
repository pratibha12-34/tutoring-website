const mongoose = require('mongoose');

const BUCKET_NAME = 'privateUploads';

function getBucket() {
    const database = mongoose.connection.db;
    if (!database) {
        throw new Error('MongoDB is not connected.');
    }
    return new mongoose.mongo.GridFSBucket(database, { bucketName: BUCKET_NAME });
}

function isValidFileId(fileId) {
    return typeof fileId === 'string' && /^[a-f\d]{24}$/i.test(fileId);
}

function toFileId(fileId) {
    if (!isValidFileId(fileId)) {
        throw new Error('The saved file reference is invalid.');
    }
    return new mongoose.Types.ObjectId(fileId);
}

async function findPrivateFile(fileId) {
    if (!isValidFileId(fileId)) return null;
    return getBucket().find({ _id: toFileId(fileId) }).limit(1).next();
}

function uploadPrivateFile({ buffer, filename, contentType, metadata }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error('A non-empty file buffer is required.');
    }

    const bucket = getBucket();
    const id = new mongoose.Types.ObjectId();
    return new Promise((resolve, reject) => {
        const uploadStream = bucket.openUploadStream(filename, {
            id,
            metadata: { ...metadata, contentType }
        });
        uploadStream.once('error', reject);
        uploadStream.once('finish', () => resolve(id.toHexString()));
        uploadStream.end(buffer);
    });
}

function openPrivateFileDownload(fileId) {
    return getBucket().openDownloadStream(toFileId(fileId));
}

async function deletePrivateFile(fileId) {
    if (!isValidFileId(fileId)) return false;
    const bucket = getBucket();
    const id = toFileId(fileId);
    const file = await bucket.find({ _id: id }).limit(1).next();
    if (!file) return false;
    await bucket.delete(id);
    return true;
}

module.exports = {
    deletePrivateFile,
    findPrivateFile,
    isValidFileId,
    openPrivateFileDownload,
    uploadPrivateFile
};
