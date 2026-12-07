const mongoose = require('mongoose');
const PushSubscription = require('../models/pushSubscription');

function isValidSubscription(subscription) {
    return subscription
        && typeof subscription.endpoint === 'string'
        && subscription.endpoint.length <= 2048
        && /^https:\/\//.test(subscription.endpoint)
        && subscription.keys
        && typeof subscription.keys.p256dh === 'string'
        && typeof subscription.keys.auth === 'string'
        && subscription.keys.p256dh.length <= 256
        && subscription.keys.auth.length <= 256;
}

async function savePushSubscription(req, res) {
    const subscription = req.body;
    if (!isValidSubscription(subscription)) {
        return res.status(400).json({ error: 'A valid browser push subscription is required.' });
    }

    try {
        await PushSubscription.findOneAndUpdate(
            { endpoint: subscription.endpoint },
            {
                $set: {
                    userId: new mongoose.Types.ObjectId(req.auth.userId),
                    endpoint: subscription.endpoint,
                    keys: {
                        p256dh: subscription.keys.p256dh,
                        auth: subscription.keys.auth
                    },
                    expirationTime: Number.isFinite(subscription.expirationTime)
                        ? subscription.expirationTime
                        : null
                }
            },
            { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
        );
        return res.status(201).json({ message: 'This device is set up for push notifications.' });
    } catch (error) {
        console.error('Could not save an admin push subscription:', error);
        return res.status(500).json({ error: 'Could not enable push notifications for this device.' });
    }
}

async function deletePushSubscription(req, res) {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || endpoint.length > 2048) {
        return res.status(400).json({ error: 'A valid browser push endpoint is required.' });
    }

    try {
        await PushSubscription.deleteOne({
            userId: new mongoose.Types.ObjectId(req.auth.userId),
            endpoint
        });
        return res.status(204).end();
    } catch (error) {
        console.error('Could not remove an admin push subscription:', error);
        return res.status(500).json({ error: 'Could not disable push notifications for this device.' });
    }
}

module.exports = { deletePushSubscription, savePushSubscription };
