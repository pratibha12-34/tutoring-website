const mongoose = require('mongoose');

const playArenaScoreSchema = new mongoose.Schema({
    playerKey: { type: String, required: true, minlength: 16, maxlength: 80 },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    categoryKey: { type: String, required: true, trim: true, lowercase: true },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlayQuiz', required: true },
    quizTitle: { type: String, required: true, trim: true, maxlength: 100 },
    score: { type: Number, required: true, min: 0 },
    totalQuestions: { type: Number, required: true, min: 1 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    completedAt: { type: Date, required: true }
}, { timestamps: true });

playArenaScoreSchema.index({ categoryKey: 1, playerKey: 1 }, { unique: true });
playArenaScoreSchema.index({ categoryKey: 1, percentage: -1, score: -1, completedAt: 1 });

module.exports = mongoose.model('PlayArenaScore', playArenaScoreSchema);
