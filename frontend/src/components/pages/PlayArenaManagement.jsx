import { useEffect, useState } from 'react';
import { AddCircle, Delete, Edit, Save } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';
import './PlayArenaManagement.css';

function createQuestion() {
    return { prompt: '', choices: ['', '', '', ''], correctIndex: 0, explanation: '' };
}

function createEmptyForm() {
    return { title: '', category: '', description: '', questions: [createQuestion()] };
}

function mapQuizToForm(quiz) {
    return {
        title: quiz.title,
        category: quiz.category,
        description: quiz.description || '',
        questions: quiz.questions.map((question) => ({
            prompt: question.prompt,
            choices: [...question.choices],
            correctIndex: question.correctIndex,
            explanation: question.explanation || ''
        }))
    };
}

const PlayArenaManagement = ({ action }) => {
    const [quizzes, setQuizzes] = useState([]);
    const [form, setForm] = useState(createEmptyForm);
    const [editingId, setEditingId] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const showForm = action === 'add' || Boolean(editingId);
    const showQuizList = action !== 'add';

    useEffect(() => {
        let isCurrent = true;
        apiRequest('/play-arena/admin/quizzes')
            .then((result) => {
                if (isCurrent) setQuizzes(result);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message);
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });
        return () => { isCurrent = false; };
    }, []);

    useEffect(() => {
        if (editingId) {
            document.getElementById('play-arena-quiz-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [editingId]);

    function resetForm() {
        setForm(createEmptyForm());
        setEditingId('');
    }

    function updateQuestion(questionIndex, field, value) {
        setForm((current) => ({
            ...current,
            questions: current.questions.map((question, index) => (
                index === questionIndex ? { ...question, [field]: value } : question
            ))
        }));
    }

    function updateChoice(questionIndex, choiceIndex, value) {
        setForm((current) => ({
            ...current,
            questions: current.questions.map((question, index) => (
                index === questionIndex
                    ? { ...question, choices: question.choices.map((choice, currentChoiceIndex) => (
                        currentChoiceIndex === choiceIndex ? value : choice
                    )) }
                    : question
            ))
        }));
    }

    function addChoice(questionIndex) {
        setForm((current) => ({
            ...current,
            questions: current.questions.map((question, index) => (
                index === questionIndex && question.choices.length < 6
                    ? { ...question, choices: [...question.choices, ''] }
                    : question
            ))
        }));
    }

    function removeChoice(questionIndex, choiceIndex) {
        setForm((current) => ({
            ...current,
            questions: current.questions.map((question, index) => {
                if (index !== questionIndex || question.choices.length <= 2) return question;
                const choices = question.choices.filter((_, currentChoiceIndex) => currentChoiceIndex !== choiceIndex);
                const correctIndex = question.correctIndex === choiceIndex
                    ? 0
                    : question.correctIndex > choiceIndex ? question.correctIndex - 1 : question.correctIndex;
                return { ...question, choices, correctIndex };
            })
        }));
    }

    async function saveQuiz(event) {
        event.preventDefault();
        setError('');
        setNotice('');
        setSaving(true);
        try {
            const updatedQuiz = await apiRequest(
                editingId ? `/play-arena/quizzes/${editingId}` : '/play-arena/quizzes',
                { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(form) }
            );
            setQuizzes((current) => editingId
                ? current.map((quiz) => quiz._id === editingId ? updatedQuiz : quiz)
                : [...current, updatedQuiz].sort((a, b) => (
                    a.category.localeCompare(b.category) || a.title.localeCompare(b.title)
                )));
            setNotice(editingId ? 'Quiz updated.' : 'Quiz created and published.');
            resetForm();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    function editQuiz(quiz) {
        setError('');
        setNotice('');
        setEditingId(quiz._id);
        setForm(mapQuizToForm(quiz));
    }

    async function deleteQuiz(quiz) {
        if (!window.confirm(`Delete "${quiz.title}"? This quiz will no longer be playable. Existing category scores will remain on the leaderboard.`)) return;
        setError('');
        setNotice('');
        setDeletingId(quiz._id);
        try {
            const result = await apiRequest(`/play-arena/quizzes/${quiz._id}`, { method: 'DELETE' });
            setQuizzes((current) => current.filter((entry) => entry._id !== quiz._id));
            if (editingId === quiz._id) resetForm();
            setNotice(result.message);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setDeletingId('');
        }
    }

    return (
        <section className="play-arena-admin" id="play-arena-management" aria-labelledby="play-arena-admin-heading">
            <Link className="play-arena-admin-back" to="/admin">← Back to dashboard</Link>
            <header className="play-arena-admin-heading">
                <div>
                    <p className="admin-fees-description">PUBLIC QUIZ CONTENT</p>
                    <h2 id="play-arena-admin-heading">
                        {action === 'add' ? 'Add a Play Arena quiz' : action === 'edit' ? 'Edit a Play Arena quiz' : 'Delete a Play Arena quiz'}
                    </h2>
                </div>
                <span>{quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'}</span>
            </header>
            <p className="play-arena-admin-intro">
                {action === 'add'
                    ? 'Create a category-based quiz for all visitors. Questions and explanations are public; correct answers stay private until a play is submitted.'
                    : action === 'edit'
                        ? 'Choose a quiz to edit its category, questions, answers, or explanations.'
                        : 'Choose a quiz to remove it from Play Arena. Existing category scores remain on the leaderboard.'}
            </p>
            {error && <p className="play-arena-admin-error" role="alert">{error}</p>}
            {notice && <p className="play-arena-admin-notice" role="status">{notice}</p>}
            {showForm && <form className="play-arena-admin-form" id="play-arena-quiz-form" onSubmit={saveQuiz}>
                <div className="play-arena-admin-form-heading">
                    <h3>{editingId ? 'Edit quiz' : 'Create a quiz'}</h3>
                    {editingId && <button className="play-arena-admin-cancel" type="button" onClick={resetForm}>Cancel editing</button>}
                </div>
                <div className="play-arena-admin-meta">
                    <label>Quiz title
                        <input
                            type="text"
                            minLength={3}
                            maxLength={100}
                            value={form.title}
                            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                            required
                        />
                    </label>
                    <label>Category
                        <input
                            type="text"
                            minLength={2}
                            maxLength={60}
                            placeholder="e.g. Mathematics"
                            value={form.category}
                            onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                            required
                        />
                    </label>
                    <label className="play-arena-admin-description">Description
                        <textarea
                            rows={2}
                            maxLength={500}
                            value={form.description}
                            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                        />
                    </label>
                </div>
                <div className="play-arena-admin-questions">
                    {form.questions.map((question, questionIndex) => (
                        <fieldset className="play-arena-admin-question" key={questionIndex}>
                            <legend>Question {questionIndex + 1}</legend>
                            {form.questions.length > 1 && (
                                <button
                                    className="play-arena-admin-remove-question"
                                    type="button"
                                    onClick={() => setForm((current) => ({
                                        ...current,
                                        questions: current.questions.filter((_, index) => index !== questionIndex)
                                    }))}
                                >
                                    <Delete /> Remove question
                                </button>
                            )}
                            <label>Question text
                                <textarea
                                    rows={2}
                                    minLength={5}
                                    maxLength={500}
                                    value={question.prompt}
                                    onChange={(event) => updateQuestion(questionIndex, 'prompt', event.target.value)}
                                    required
                                />
                            </label>
                            <div className="play-arena-admin-choices">
                                {question.choices.map((choice, choiceIndex) => (
                                    <label key={choiceIndex}>Choice {choiceIndex + 1}
                                        <span className="play-arena-admin-choice-field">
                                            <input
                                                type="text"
                                                maxLength={200}
                                                value={choice}
                                                onChange={(event) => updateChoice(questionIndex, choiceIndex, event.target.value)}
                                                required
                                            />
                                            {question.choices.length > 2 && (
                                                <button type="button" aria-label={`Remove choice ${choiceIndex + 1}`} onClick={() => removeChoice(questionIndex, choiceIndex)}>
                                                    <Delete />
                                                </button>
                                            )}
                                        </span>
                                    </label>
                                ))}
                            </div>
                            <div className="play-arena-admin-question-actions">
                                {question.choices.length < 6 && (
                                    <button className="play-arena-admin-add-choice" type="button" onClick={() => addChoice(questionIndex)}>
                                        <AddCircle /> Add choice
                                    </button>
                                )}
                                <label>Correct answer
                                    <select
                                        value={question.correctIndex}
                                        onChange={(event) => updateQuestion(questionIndex, 'correctIndex', Number(event.target.value))}
                                    >
                                        {question.choices.map((choice, choiceIndex) => (
                                            <option value={choiceIndex} key={choiceIndex}>
                                                {String.fromCharCode(65 + choiceIndex)}{choice.trim() ? ` · ${choice}` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                            <label>Answer explanation
                                <textarea
                                    rows={2}
                                    maxLength={1000}
                                    value={question.explanation}
                                    onChange={(event) => updateQuestion(questionIndex, 'explanation', event.target.value)}
                                />
                            </label>
                        </fieldset>
                    ))}
                    {form.questions.length < 50 && (
                        <button
                            className="play-arena-admin-add-question"
                            type="button"
                            onClick={() => setForm((current) => ({ ...current, questions: [...current.questions, createQuestion()] }))}
                        >
                            <AddCircle /> Add question
                        </button>
                    )}
                </div>
                <button className="play-arena-admin-save" type="submit" disabled={saving}>
                    {editingId ? <Save /> : <AddCircle />}
                    {saving ? 'Saving…' : editingId ? 'Update quiz' : 'Create and publish quiz'}
                </button>
            </form>}

            {showQuizList && <div className="play-arena-admin-list">
                <h3>{action === 'edit' ? 'Select a quiz to edit' : 'Select a quiz to delete'}</h3>
                {loading ? <p>Loading quizzes…</p> : quizzes.length ? quizzes.map((quiz) => (
                    <article className="play-arena-admin-quiz" key={quiz._id}>
                        <div>
                            <span>{quiz.category} · {quiz.questions.length} questions</span>
                            <h4>{quiz.title}</h4>
                        </div>
                        <div className="play-arena-admin-quiz-actions">
                            {action === 'edit' && (
                                <button type="button" onClick={() => editQuiz(quiz)} aria-label={`Edit ${quiz.title}`}>
                                    <Edit /> Edit
                                </button>
                            )}
                            {action === 'delete' && (
                                <button type="button" onClick={() => deleteQuiz(quiz)} disabled={deletingId === quiz._id} aria-label={`Delete ${quiz.title}`}>
                                    <Delete /> {deletingId === quiz._id ? 'Deleting…' : 'Delete'}
                                </button>
                            )}
                        </div>
                    </article>
                )) : <p>{action === 'edit' ? 'No quizzes are available to edit yet.' : 'No quizzes are available to delete yet.'}</p>}
            </div>}
        </section>
    );
};

export default PlayArenaManagement;
