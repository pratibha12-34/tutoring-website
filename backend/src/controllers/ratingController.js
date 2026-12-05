const mongoose = require('mongoose');
const Rating = require('../models/rating');
const Course = require('../models/courses');
const Batch = require('../models/batches');
const { getRatingSummary } = require('../services/ratingSummaries');

function getRatedItemModel(itemType) {
    if (itemType === 'course') return Course;
    if (itemType === 'batch') return Batch;
    return null;
}

function validateRatingTarget(req, res) {
    const model = getRatedItemModel(req.params.itemType);
    if (!model || !mongoose.isValidObjectId(req.params.itemId)) {
        res.status(400).json({ error: 'Choose a valid course or batch to rate.' });
        return null;
    }
    return { model, itemId: new mongoose.Types.ObjectId(req.params.itemId) };
}

async function getMyRating(req, res) {
    const target = validateRatingTarget(req, res);
    if (!target) return;

    try {
        const rating = await Rating.findOne({
            userId: req.auth.userId,
            itemType: req.params.itemType,
            itemId: target.itemId
        }).select('rating').lean();
        return res.json({ rating: rating?.rating ?? null });
    } catch (error) {
        console.error('Could not load the account rating:', error);
        return res.status(500).json({ error: 'Could not load your rating.' });
    }
}

async function submitRating(req, res) {
    const target = validateRatingTarget(req, res);
    if (!target) return;

    const rating = req.body?.rating;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'Choose a whole-number rating from 1 to 5 stars.' });
    }

    try {
        const itemExists = await target.model.exists({ _id: target.itemId });
        if (!itemExists) {
            return res.status(404).json({ error: `The ${req.params.itemType} was not found.` });
        }

        await Rating.create({
            userId: req.auth.userId,
            itemType: req.params.itemType,
            itemId: target.itemId,
            rating
        });
        const summary = await getRatingSummary(req.params.itemType, target.itemId);
        return res.status(201).json({ rating, ...summary });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'You have already rated this item. Ratings cannot be changed.' });
        }
        console.error('Could not save the account rating:', error);
        return res.status(500).json({ error: 'Could not save your rating.' });
    }
}

module.exports = { getMyRating, submitRating };
