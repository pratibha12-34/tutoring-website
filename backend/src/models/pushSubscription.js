const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Register',
        required: true,
        index: true
    },
    endpoint: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2048
    },
    keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true }
    },
    expirationTime: {
        type: Number,
        default: null
    }
}, { timestamps: true });

pushSubscriptionSchema.index({ endpoint: 1 }, { unique: true });

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema, 'pushsubscriptions');
