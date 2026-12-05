const mongoose = require('mongoose');

const quizQuestionSchema = new mongoose.Schema({
    prompt: { type: String, required: true, trim: true, maxlength: 500 },
    choices: {
        type: [{ type: String, trim: true, maxlength: 200 }],
        required: true,
        validate: {
            validator: (choices) => choices.length >= 2 && choices.length <= 6 && choices.every(Boolean),
            message: 'Each question must have between 2 and 6 non-empty choices.'
        }
    },
    correctIndex: {
        type: Number,
        required: true,
        min: 0,
        validate: {
            validator: function isValidChoiceIndex(index) {
                return Number.isInteger(index) && index < this.choices.length;
            },
            message: 'Choose a correct answer from the available choices.'
        }
    },
    explanation: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const playQuizSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    categoryKey: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    questions: {
        type: [quizQuestionSchema],
        required: true,
        validate: {
            validator: (questions) => questions.length >= 1 && questions.length <= 50,
            message: 'A quiz must contain between 1 and 50 questions.'
        }
    }
}, { timestamps: true });

playQuizSchema.index({ categoryKey: 1, title: 1 });

module.exports = mongoose.model('PlayQuiz', playQuizSchema);
