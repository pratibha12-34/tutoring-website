function normalizeCategory(category) {
    return category.trim().replace(/\s+/g, ' ');
}

function validateQuizInput(data) {
    const title = typeof data?.title === 'string' ? data.title.trim() : '';
    const category = typeof data?.category === 'string' ? normalizeCategory(data.category) : '';
    const description = typeof data?.description === 'string' ? data.description.trim() : '';
    const questions = data?.questions;

    if (title.length < 3 || title.length > 100) {
        return { error: 'Quiz title must be between 3 and 100 characters.' };
    }
    if (category.length < 2 || category.length > 60) {
        return { error: 'Category must be between 2 and 60 characters.' };
    }
    if (description.length > 500) {
        return { error: 'Quiz description must be 500 characters or fewer.' };
    }
    if (!Array.isArray(questions) || questions.length < 1 || questions.length > 50) {
        return { error: 'A quiz must contain between 1 and 50 questions.' };
    }

    const validatedQuestions = [];
    for (const [questionIndex, question] of questions.entries()) {
        const prompt = typeof question?.prompt === 'string' ? question.prompt.trim() : '';
        const explanation = typeof question?.explanation === 'string' ? question.explanation.trim() : '';
        const choices = Array.isArray(question?.choices)
            ? question.choices.map((choice) => typeof choice === 'string' ? choice.trim() : '')
            : [];
        const correctIndex = question?.correctIndex;

        if (prompt.length < 5 || prompt.length > 500) {
            return { error: `Question ${questionIndex + 1} must be between 5 and 500 characters.` };
        }
        if (choices.length < 2 || choices.length > 6 || choices.some((choice) => !choice || choice.length > 200)) {
            return { error: `Question ${questionIndex + 1} must have between 2 and 6 choices, each no longer than 200 characters.` };
        }
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= choices.length) {
            return { error: `Choose a correct answer for question ${questionIndex + 1}.` };
        }
        if (explanation.length > 1000) {
            return { error: `The explanation for question ${questionIndex + 1} must be 1000 characters or fewer.` };
        }
        validatedQuestions.push({ prompt, choices, correctIndex, explanation });
    }

    const value = {
        title,
        category,
        categoryKey: category.toLowerCase(),
        description,
        questions: validatedQuestions
    };
    if (Buffer.byteLength(JSON.stringify(value), 'utf8') > 80 * 1024) {
        return { error: 'Quiz content is too large. Reduce the amount of question text or explanations.' };
    }
    return { value };
}

function validateAttemptInput(data) {
    const quizId = typeof data?.quizId === 'string' ? data.quizId.trim() : '';
    const displayName = typeof data?.displayName === 'string' ? data.displayName.trim() : '';
    const playerKey = typeof data?.playerKey === 'string' ? data.playerKey.trim() : '';
    const answers = data?.answers;

    if (!/^[a-f\d]{24}$/i.test(quizId)) return { error: 'Choose a valid quiz.' };
    if (displayName.length < 2 || displayName.length > 40 || /[\u0000-\u001f\u007f]/.test(displayName)) {
        return { error: 'Leaderboard name must be between 2 and 40 characters.' };
    }
    if (!/^[A-Za-z0-9-]{16,80}$/.test(playerKey)) {
        return { error: 'Could not identify this play session. Refresh the page and try again.' };
    }
    if (!Array.isArray(answers) || answers.length > 50 || answers.some((answer) => !Number.isInteger(answer))) {
        return { error: 'Submit a valid answer for each quiz question.' };
    }
    return { value: { quizId, displayName, playerKey, answers } };
}

module.exports = { validateQuizInput, validateAttemptInput };
