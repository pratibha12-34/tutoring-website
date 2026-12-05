const { cert, getApps, initializeApp } = require('firebase-admin/app');
const { getStorage } = require('firebase-admin/storage');

const PROFILE_STORAGE_APP_NAME = 'student-profile-storage';

function getStudentProfileBucket() {
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    if (!projectId || !clientEmail || !privateKey || !bucketName) {
        throw new Error('Firebase Storage is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, and FIREBASE_STORAGE_BUCKET.');
    }

    let app = getApps().find((registeredApp) => registeredApp.name === PROFILE_STORAGE_APP_NAME);
    if (!app) {
        app = initializeApp({
            credential: cert({ projectId, clientEmail, privateKey }),
            storageBucket: bucketName
        }, PROFILE_STORAGE_APP_NAME);
    }
    return getStorage(app).bucket(bucketName);
}

module.exports = { getStudentProfileBucket };
