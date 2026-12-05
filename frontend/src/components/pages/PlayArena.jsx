import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowBack, CheckCircle, EmojiEvents, SportsEsports } from '@mui/icons-material';
import ThemeToggle from '../ThemeToggle.jsx';
import { apiRequest } from '../api.js';
import './PlayArena.css';

const DISPLAY_NAME_KEY = 'play-arena-display-name';
const PLAYER_KEY = 'play-arena-player-key';

function getPlayerKey() {
    let playerKey = window.localStorage.getItem(PLAYER_KEY);
    if (!playerKey) {
        playerKey = typeof window.crypto?.randomUUID === 'function'
            ? window.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        window.localStorage.setItem(PLAYER_KEY, playerKey);
    }
    return playerKey;
}

const PlayArena = () => {
    const [quizzes, setQuizzes] = useState([]);
    const [savedCategories, setSavedCategories] = useState([]);
    const [quizCategory, setQuizCategory] = useState('');
    const [leaderboardCategory, setLeaderboardCategory] = useState('');
    const [leaderboard, setLeaderboard] = useState([]);
    const [loadedLeaderboardCategory, setLoadedLeaderboardCategory] = useState('');
    const [leaderboardError, setLeaderboardError] = useState('');
    const [displayName, setDisplayName] = useState(() => window.localStorage.getItem(DISPLAY_NAME_KEY) || '');
    const [selectedQuiz, setSelectedQuiz] = useState(null);
    const [questionIndex, setQuestionIndex] = useState(0);
    const [selectedChoice, setSelectedChoice] = useState(null);
    const [answers, setAnswers] = useState([]);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let isCurrent = true;
        Promise.all([
            apiRequest('/play-arena/quizzes'),
            apiRequest('/play-arena/leaderboard/categories')
        ])
            .then(([quizList, categories]) => {
                if (!isCurrent) return;
                const availableCategories = [...new Set([
                    ...quizList.map((quiz) => quiz.category),
                    ...categories
                ])].sort((a, b) => a.localeCompare(b));
                setQuizzes(quizList);
                setSavedCategories(categories);
                setQuizCategory(quizList[0]?.category || '');
                setLeaderboardCategory(availableCategories[0] || '');
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message);
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });
        return () => { isCurrent = false; };
    }, []);

    const categories = useMemo(() => [...new Set([
        ...quizzes.map((quiz) => quiz.category),
        ...savedCategories
    ])].sort((a, b) => a.localeCompare(b)), [quizzes, savedCategories]);
    const visibleQuizzes = useMemo(
        () => quizzes.filter((quiz) => quiz.category === quizCategory),
        [quizzes, quizCategory]
    );
    const leaderboardLoading = Boolean(leaderboardCategory && loadedLeaderboardCategory !== leaderboardCategory);
    const question = selectedQuiz?.questions[questionIndex];

    useEffect(() => {
        if (!leaderboardCategory) return undefined;
        let isCurrent = true;
        apiRequest(`/play-arena/leaderboard?category=${encodeURIComponent(leaderboardCategory)}`)
            .then((entries) => {
                if (isCurrent) {
                    setLeaderboard(entries);
                    setLeaderboardError('');
                }
            })
            .catch((requestError) => {
                if (isCurrent) setLeaderboardError(requestError.message);
            })
            .finally(() => {
                if (isCurrent) setLoadedLeaderboardCategory(leaderboardCategory);
            });
        return () => { isCurrent = false; };
    }, [leaderboardCategory, result]);

    function startQuiz(quiz) {
        const name = displayName.trim();
        if (name.length < 2) {
            setError('Enter a leaderboard name with at least 2 characters before playing.');
            return;
        }
        window.localStorage.setItem(DISPLAY_NAME_KEY, name);
        setError('');
        setLeaderboardCategory(quiz.category);
        setSelectedQuiz(quiz);
        setQuestionIndex(0);
        setSelectedChoice(null);
        setAnswers([]);
        setResult(null);
    }

    async function submitQuiz(submittedAnswers) {
        setError('');
        setSubmitting(true);
        try {
            const attemptResult = await apiRequest('/play-arena/attempts', {
                method: 'POST',
                body: JSON.stringify({
                    quizId: selectedQuiz.id,
                    displayName: displayName.trim(),
                    playerKey: getPlayerKey(),
                    answers: submittedAnswers
                })
            });
            setAnswers(submittedAnswers);
            setResult(attemptResult);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmitting(false);
        }
    }

    function continueQuiz() {
        if (selectedChoice === null || !question || !selectedQuiz) return;
        const updatedAnswers = [...answers, selectedChoice];
        if (questionIndex === selectedQuiz.questions.length - 1) {
            submitQuiz(updatedAnswers);
            return;
        }
        setAnswers(updatedAnswers);
        setQuestionIndex((current) => current + 1);
        setSelectedChoice(null);
    }

    function returnToQuizList() {
        setSelectedQuiz(null);
        setResult(null);
        setQuestionIndex(0);
        setSelectedChoice(null);
        setAnswers([]);
    }

    return (
        <main className="play-arena-page">
            <header className="play-arena-topbar">
                <Link to="/" className="play-arena-back"><ArrowBack /> Home</Link>
                <ThemeToggle />
            </header>
            <section className="arena-hero">
                <span className="arena-hero-icon"><SportsEsports /></span>
                <p className="arena-kicker">LEARN A LITTLE. PLAY A LITTLE.</p>
                <h1>Play Arena</h1>
                <p>Play free quizzes without an account, learn from each answer, and compare your best scores.</p>
            </section>

            {error && <p className="arena-error" role="alert">{error}</p>}
            {loading ? <p className="arena-loading">Loading quizzes…</p> : (
                <>
                    {!selectedQuiz ? (
                        <section className="arena-quiz-browser" aria-labelledby="arena-quiz-list-heading">
                            <div className="arena-player-options">
                                <label htmlFor="arena-display-name">Leaderboard name
                                    <input
                                        id="arena-display-name"
                                        type="text"
                                        autoComplete="nickname"
                                        maxLength={40}
                                        placeholder="Choose a name to show on the leaderboard"
                                        value={displayName}
                                        onChange={(event) => {
                                            setDisplayName(event.target.value);
                                            setError('');
                                        }}
                                    />
                                </label>
                                <p>No account is needed. Your best score is saved in this browser under this name.</p>
                            </div>
                            {quizzes.length > 0 && (
                                <label className="arena-category-filter" htmlFor="arena-quiz-category">Quiz category
                                    <select id="arena-quiz-category" value={quizCategory} onChange={(event) => setQuizCategory(event.target.value)}>
                                        {categories
                                            .filter((category) => quizzes.some((quiz) => quiz.category === category))
                                            .map((category) => <option value={category} key={category}>{category}</option>)}
                                    </select>
                                </label>
                            )}
                            <h2 id="arena-quiz-list-heading">Choose a quiz</h2>
                            {visibleQuizzes.length ? (
                                <div className="arena-quiz-grid">
                                    {visibleQuizzes.map((quiz) => (
                                        <article className="arena-quiz-option" key={quiz.id}>
                                            <span className="arena-quiz-category">{quiz.category}</span>
                                            <h3>{quiz.title}</h3>
                                            <p>{quiz.description || 'Test your knowledge and learn from the explanations.'}</p>
                                            <span className="arena-quiz-question-count">{quiz.questions.length} questions</span>
                                            <button className="arena-primary-button" type="button" onClick={() => startQuiz(quiz)}>
                                                Play quiz
                                            </button>
                                        </article>
                                    ))}
                                </div>
                            ) : <p className="arena-empty">No quizzes are available in this category yet.</p>}
                            {!quizzes.length && <p className="arena-empty">New quizzes will appear here soon.</p>}
                        </section>
                    ) : (
                        <section className="quiz-card" aria-label={`${selectedQuiz.title} quiz`}>
                            {result ? (
                                <div className="quiz-result" aria-live="polite">
                                    <span className="quiz-result-icon"><EmojiEvents /></span>
                                    <p className="arena-kicker">QUIZ COMPLETE · {selectedQuiz.category}</p>
                                    <h2>You scored {result.score} out of {result.totalQuestions}</h2>
                                    <p className="arena-result-percent">{result.percentage}%</p>
                                    <p>Your best score in this category: {result.bestScore}/{result.bestTotalQuestions} ({result.bestPercentage}%).</p>
                                    {result.percentage < 70 && (
                                        <aside className="arena-improvement-tip">
                                            <strong>Tip to improve:</strong> Review the explanations for the questions you missed, then practise these topics with a guided course.
                                            <Link to="/allcourses">Explore our courses</Link>
                                        </aside>
                                    )}
                                    <div className="arena-answer-review">
                                        <h3>Answer review</h3>
                                        {result.review.map((item, index) => (
                                            <article className="arena-review-item" key={`${index}-${item.prompt}`}>
                                                <h4>{index + 1}. {item.prompt}</h4>
                                                <p className={item.selectedChoice === item.correctChoice ? 'arena-answer-correct' : 'arena-answer-incorrect'}>
                                                    Your answer: {item.choices[item.selectedChoice]}
                                                </p>
                                                {item.selectedChoice !== item.correctChoice && (
                                                    <p className="arena-answer-correct">Correct answer: {item.choices[item.correctChoice]}</p>
                                                )}
                                                {item.explanation && <p className="arena-review-explanation">{item.explanation}</p>}
                                            </article>
                                        ))}
                                    </div>
                                    <div className="arena-result-actions">
                                        <button className="arena-primary-button" type="button" onClick={() => startQuiz(selectedQuiz)}>Play again</button>
                                        <button className="arena-secondary-button" type="button" onClick={returnToQuizList}>Choose another quiz</button>
                                    </div>
                                </div>
                            ) : question && (
                                <>
                                    <div className="quiz-progress-row">
                                        <span>{selectedQuiz.category} · {selectedQuiz.title}</span>
                                        <span>Question {questionIndex + 1} of {selectedQuiz.questions.length}</span>
                                    </div>
                                    <div className="quiz-progress-track" aria-label={`Question ${questionIndex + 1} of ${selectedQuiz.questions.length}`}>
                                        <span style={{ width: `${((questionIndex + 1) / selectedQuiz.questions.length) * 100}%` }} />
                                    </div>
                                    <h2 className="quiz-question">{question.prompt}</h2>
                                    <div className="quiz-choices">
                                        {question.choices.map((choice, index) => (
                                            <button
                                                className={`quiz-choice${selectedChoice === index ? ' is-selected' : ''}`}
                                                type="button"
                                                key={`${index}-${choice}`}
                                                onClick={() => setSelectedChoice(index)}
                                                aria-pressed={selectedChoice === index}
                                            >
                                                <span>{String.fromCharCode(65 + index)}</span>{choice}
                                                {selectedChoice === index && <CheckCircle />}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        className="arena-primary-button"
                                        type="button"
                                        onClick={continueQuiz}
                                        disabled={selectedChoice === null || submitting}
                                    >
                                        {submitting ? 'Checking your score…' : questionIndex === selectedQuiz.questions.length - 1 ? 'Finish quiz' : 'Next question'}
                                    </button>
                                </>
                            )}
                        </section>
                    )}
                </>
            )}

            <section className="arena-leaderboard" aria-labelledby="arena-leaderboard-heading">
                <div className="arena-leaderboard-heading">
                    <div>
                        <p className="arena-kicker">TOP PLAYERS</p>
                        <h2 id="arena-leaderboard-heading">Category leaderboard</h2>
                    </div>
                    {categories.length > 0 && (
                        <label htmlFor="arena-leaderboard-category">Category
                            <select
                                id="arena-leaderboard-category"
                                value={leaderboardCategory}
                                onChange={(event) => setLeaderboardCategory(event.target.value)}
                            >
                                {categories.map((category) => <option value={category} key={category}>{category}</option>)}
                            </select>
                        </label>
                    )}
                </div>
                {leaderboardError && <p className="arena-error" role="alert">{leaderboardError}</p>}
                <div className="arena-leaderboard-table-wrap">
                    <table>
                        <thead>
                            <tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Best quiz</th><th scope="col">Score</th><th scope="col">Result</th></tr>
                        </thead>
                        <tbody>
                            {leaderboardLoading ? (
                                <tr><td colSpan="5">Loading leaderboard…</td></tr>
                            ) : leaderboard.length ? leaderboard.map((entry) => (
                                <tr key={`${entry.rank}-${entry.displayName}`}>
                                    <td>{entry.rank}</td>
                                    <td>{entry.displayName}</td>
                                    <td>{entry.quizTitle}</td>
                                    <td>{entry.score}/{entry.totalQuestions}</td>
                                    <td>{Number(entry.percentage).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%</td>
                                </tr>
                            )) : (
                                <tr><td colSpan="5">No scores in this category yet. Be the first to play!</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <p className="arena-leaderboard-note">Players are ranked by percentage, then score. Only each browser’s best category score is shown.</p>
            </section>
            <Link className="arena-notes-link" to="/allcourses">Explore courses and build your skills</Link>
        </main>
    );
};

export default PlayArena;
