const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Register',
        required: true
    },
    itemType: {
        type: String,
        enum: ['course', 'batch'],
        required: true
    },
    itemId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
        validate: {
            validator: Number.isInteger,
            message: 'A rating must be a whole number from 1 to 5.'
        }
    }
}, { timestamps: true });

ratingSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
ratingSchema.index({ itemType: 1, itemId: 1 });

module.exports = mongoose.model('Rating', ratingSchema);
