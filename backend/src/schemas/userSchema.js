const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        minlength: 3,
        maxlength: 32
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },
    passwordHash: {
        type: String,
        required: true,
        select: false
    },
    role: {
        type: String,
        enum: ['student', 'teacher', 'admin'],
        required: true
    },
    teacherApplicationStatus: {
        type: String,
        enum: ['pending', 'accepted', 'rejected'],
        default: null,
        select: false
    },
    phone: {
        type: String,
        trim: true,
        default: '',
        select: false,
        maxlength: 16,
        validate: value => value === '' || /^\+?[1-9]\d{7,14}$/.test(value)
    },
    upiVpa: {
        type: String,
        trim: true,
        lowercase: true,
        default: '',
        select: false,
        maxlength: 100,
        validate: value => value === '' || /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(value)
    },
    tuitionClass: {
        type: String,
        trim: true,
        maxlength: 80,
        default: ''
    },
    tuitionCourseIds: {
        type: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Course'
        }],
        default: []
    },
    tuitionRequestStatus: {
        type: String,
        enum: ['pending', 'approved', 'rejected', null],
        default: null
    },
    tuitionReviewedAt: {
        type: Date,
        default: null
    },
    tuitionReviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Register',
        default: null
    },
    profilePhoto: {
        objectKey: { type: String, trim: true, default: '' },
        contentType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'] },
        size: { type: Number, min: 1, max: 5 * 1024 * 1024 },
        uploadedAt: { type: Date }
    }
}, { timestamps: true });

module.exports = userSchema;
