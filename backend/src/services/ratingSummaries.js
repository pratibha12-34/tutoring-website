const Rating = require('../models/rating');

async function addRatingSummaries(items, itemType) {
    if (!items.length) return items;

    const summaries = await Rating.aggregate([
        {
            $match: {
                itemType,
                itemId: { $in: items.map((item) => item._id) }
            }
        },
        {
            $group: {
                _id: '$itemId',
                average: { $avg: '$rating' },
                count: { $sum: 1 }
            }
        }
    ]);
    const summariesById = new Map(summaries.map((summary) => [summary._id.toString(), summary]));

    return items.map((item) => {
        const summary = summariesById.get(item._id.toString());
        const value = typeof item.toObject === 'function' ? item.toObject() : item;
        return {
            ...value,
            ratingAverage: summary ? Math.round(summary.average * 10) / 10 : 0,
            ratingCount: summary?.count || 0
        };
    });
}

async function getRatingSummary(itemType, itemId) {
    const [item] = await addRatingSummaries([{ _id: itemId }], itemType);
    return {
        ratingAverage: item.ratingAverage,
        ratingCount: item.ratingCount
    };
}

module.exports = { addRatingSummaries, getRatingSummary };
