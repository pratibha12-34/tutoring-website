const PushSubscription = require('../models/pushSubscription');
const Register = require('../models/register');

let missingConfigurationWarningLogged = false;
let webPushLibrary;

async function getWebPushLibrary() {
    if (!webPushLibrary) {
        webPushLibrary = import('web-push').then((module) => module.default || module);
    }
    return webPushLibrary;
}

function getVapidConfiguration() {
    const publicKey = process.env.WEB_PUSH_PUBLIC_KEY?.trim();
    const privateKey = process.env.WEB_PUSH_PRIVATE_KEY?.trim();
    const subject = process.env.WEB_PUSH_SUBJECT?.trim();
    const missing = [
        ['WEB_PUSH_PUBLIC_KEY', publicKey],
        ['WEB_PUSH_PRIVATE_KEY', privateKey],
        ['WEB_PUSH_SUBJECT', subject]
    ].filter(([, value]) => !value).map(([name]) => name);

    return missing.length ? { error: `Missing ${missing.join(', ')}` } : { value: { publicKey, privateKey, subject } };
}

async function sendAdminPushNotification({ title = 'Garvit admin update', body, url = '/admin?tab=notifications', tag } = {}) {
    const configuration = getVapidConfiguration();
    if (configuration.error) {
        if (!missingConfigurationWarningLogged) {
            console.warn(`Admin push notifications are unavailable: ${configuration.error}`);
            missingConfigurationWarningLogged = true;
        }
        return false;
    }
    if (typeof body !== 'string' || !body.trim()) return false;

    const { publicKey, privateKey, subject } = configuration.value;
    try {
        const webpush = await getWebPushLibrary();
        webpush.setVapidDetails(subject, publicKey, privateKey);
        const admins = await Register.find({ role: 'admin' }).select('_id').lean();
        const subscriptions = await PushSubscription.find({
            userId: { $in: admins.map((admin) => admin._id) }
        }).lean();
        if (!subscriptions.length) return false;

        const payload = JSON.stringify({
            title,
            body: body.trim().slice(0, 240),
            url,
            ...(tag ? { tag } : {})
        });
        await Promise.all(subscriptions.map(async (subscription) => {
            try {
                await webpush.sendNotification({
                    endpoint: subscription.endpoint,
                    keys: subscription.keys
                }, payload);
            } catch (error) {
                if (error.statusCode === 404 || error.statusCode === 410) {
                    await PushSubscription.deleteOne({ _id: subscription._id });
                    return;
                }
                console.error('Could not deliver an admin push notification:', error.message);
            }
        }));
        return true;
    } catch (error) {
        console.error('Could not send admin push notifications:', error.message);
        return false;
    }
}

module.exports = { sendAdminPushNotification };
