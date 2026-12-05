const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
    createQuiz,
    deleteQuiz,
    getAdminQuizzes,
    getLeaderboard,
    getLeaderboardCategories,
    getPublicQuizzes,
    submitAttempt,
    updateQuiz
} = require('../controllers/playArenaController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
const attemptLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many quiz attempts. Please try again later.' }
});

router.get('/quizzes', getPublicQuizzes);
router.get('/leaderboard/categories', getLeaderboardCategories);
router.get('/leaderboard', getLeaderboard);
router.post('/attempts', attemptLimiter, submitAttempt);
router.get('/admin/quizzes', authenticate, requireRole('admin'), getAdminQuizzes);
router.post('/quizzes', authenticate, requireRole('admin'), createQuiz);
router.put('/quizzes/:quizId', authenticate, requireRole('admin'), updateQuiz);
router.delete('/quizzes/:quizId', authenticate, requireRole('admin'), deleteQuiz);

module.exports = router;
