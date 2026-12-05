const mongoose = require('mongoose');
const PlayArenaScore = require('../models/playArenaScore');
const PlayQuiz = require('../models/playQuiz');
const { validateAttemptInput, validateQuizInput } = require('../schemas/playArenaSchema');

function toPublicQuiz(quiz) {
    return {
        id: quiz._id,
        title: quiz.title,
        category: quiz.category,
        description: quiz.description,
        questions: quiz.questions.map(({ prompt, choices, explanation }) => ({ prompt, choices, explanation }))
    };
}

async function getPublicQuizzes(req, res) {
    try {
        const quizzes = await PlayQuiz.find().sort({ categoryKey: 1, title: 1 }).lean();
        return res.json(quizzes.map(toPublicQuiz));
    } catch (error) {
        console.error('Could not load Play Arena quizzes:', error);
        return res.status(500).json({ error: 'Could not load quizzes.' });
    }
}

async function getAdminQuizzes(req, res) {
    try {
        return res.json(await PlayQuiz.find().sort({ categoryKey: 1, title: 1 }).lean());
    } catch (error) {
        console.error('Could not load Play Arena quiz management data:', error);
        return res.status(500).json({ error: 'Could not load quizzes for management.' });
    }
}

async function createQuiz(req, res) {
    const validation = validateQuizInput(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });
    try {
        return res.status(201).json(await PlayQuiz.create(validation.value));
    } catch (error) {
        console.error('Could not create Play Arena quiz:', error);
        return res.status(500).json({ error: 'Could not create the quiz.' });
    }
}

async function updateQuiz(req, res) {
    if (!mongoose.isValidObjectId(req.params.quizId)) return res.status(400).json({ error: 'Invalid quiz ID.' });
    const validation = validateQuizInput(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });
    try {
        const quiz = await PlayQuiz.findByIdAndUpdate(
            req.params.quizId,
            { $set: validation.value },
            { returnDocument: 'after', runValidators: true }
        ).lean();
        if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
        return res.json(quiz);
    } catch (error) {
        console.error('Could not update Play Arena quiz:', error);
        return res.status(500).json({ error: 'Could not update the quiz.' });
    }
}

async function deleteQuiz(req, res) {
    if (!mongoose.isValidObjectId(req.params.quizId)) return res.status(400).json({ error: 'Invalid quiz ID.' });
    try {
        const quiz = await PlayQuiz.findByIdAndDelete(req.params.quizId);
        if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
        return res.json({ message: 'Quiz deleted.' });
    } catch (error) {
        console.error('Could not delete Play Arena quiz:', error);
        return res.status(500).json({ error: 'Could not delete the quiz.' });
    }
}

async function getLeaderboardCategories(req, res) {
    try {
        const [quizCategories, scoreCategories] = await Promise.all([
            PlayQuiz.distinct('category'),
            PlayArenaScore.distinct('category')
        ]);
        return res.json([...new Set([...quizCategories, ...scoreCategories])].sort((a, b) => a.localeCompare(b)));
    } catch (error) {
        console.error('Could not load Play Arena leaderboard categories:', error);
        return res.status(500).json({ error: 'Could not load leaderboard categories.' });
    }
}

async function getLeaderboard(req, res) {
    const category = typeof req.query.category === 'string' ? req.query.category.trim().replace(/\s+/g, ' ') : '';
    if (category.length < 2 || category.length > 60) {
        return res.status(400).json({ error: 'Choose a valid leaderboard category.' });
    }
    try {
        const entries = await PlayArenaScore.find({ categoryKey: category.toLowerCase() })
            .sort({ percentage: -1, score: -1, completedAt: 1, displayName: 1 })
            .limit(50)
            .select('displayName category quizTitle score totalQuestions percentage completedAt')
            .lean();
        return res.json(entries.map((entry, index) => ({ rank: index + 1, ...entry })));
    } catch (error) {
        console.error('Could not load Play Arena leaderboard:', error);
        return res.status(500).json({ error: 'Could not load the leaderboard.' });
    }
}

async function persistBestScore(score) {
    const filter = { categoryKey: score.categoryKey, playerKey: score.playerKey };
    for (let attempt = 0; attempt < 3; attempt += 1) {
        const existing = await PlayArenaScore.findOne(filter).lean();
        if (!existing) {
            try {
                return (await PlayArenaScore.create(score)).toObject();
            } catch (error) {
                if (error.code === 11000) continue;
                throw error;
            }
        }

        const isBetter = score.percentage > existing.percentage
            || (score.percentage === existing.percentage && score.score > existing.score);
        if (!isBetter) {
            if (score.displayName === existing.displayName) return existing;
            const renamed = await PlayArenaScore.findOneAndUpdate(
                { ...filter, _id: existing._id, percentage: existing.percentage, score: existing.score },
                { $set: { displayName: score.displayName } },
                { returnDocument: 'after', runValidators: true }
            ).lean();
            if (renamed) return renamed;
            continue;
        }

        const updated = await PlayArenaScore.findOneAndUpdate(
            { ...filter, _id: existing._id, percentage: existing.percentage, score: existing.score },
            { $set: score },
            { returnDocument: 'after', runValidators: true }
        ).lean();
        if (updated) return updated;
    }
    throw new Error('Could not save the best score after concurrent updates.');
}

async function submitAttempt(req, res) {
    const validation = validateAttemptInput(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });

    try {
        const quiz = await PlayQuiz.findById(validation.value.quizId).lean();
        if (!quiz) return res.status(404).json({ error: 'This quiz is no longer available.' });
        if (validation.value.answers.length !== quiz.questions.length
            || validation.value.answers.some((answer, index) => answer < 0 || answer >= quiz.questions[index].choices.length)) {
            return res.status(400).json({ error: 'Submit one valid answer for every question.' });
        }

        const score = validation.value.answers.reduce(
            (total, answer, index) => total + Number(answer === quiz.questions[index].correctIndex),
            0
        );
        const totalQuestions = quiz.questions.length;
        const percentage = Math.round((score / totalQuestions) * 10000) / 100;
        const completedAt = new Date();
        const best = await persistBestScore({
            playerKey: validation.value.playerKey,
            displayName: validation.value.displayName,
            category: quiz.category,
            categoryKey: quiz.categoryKey,
            quizId: quiz._id,
            quizTitle: quiz.title,
            score,
            totalQuestions,
            percentage,
            completedAt
        });
        return res.json({
            score,
            totalQuestions,
            percentage,
            bestScore: best.score,
            bestTotalQuestions: best.totalQuestions,
            bestPercentage: best.percentage,
            review: quiz.questions.map((question, index) => ({
                prompt: question.prompt,
                selectedChoice: validation.value.answers[index],
                correctChoice: question.correctIndex,
                choices: question.choices,
                explanation: question.explanation
            }))
        });
    } catch (error) {
        console.error('Could not score Play Arena attempt:', error);
        return res.status(500).json({ error: 'Could not save your score. Please try again.' });
    }
}

module.exports = {
    createQuiz,
    deleteQuiz,
    getAdminQuizzes,
    getLeaderboard,
    getLeaderboardCategories,
    getPublicQuizzes,
    submitAttempt,
    updateQuiz
};
