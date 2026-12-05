const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema({
    objectKey: { type: String, required: true, select: false },
    fileName: { type: String, required: true, maxlength: 160 },
    contentType: {
        type: String,
        required: true,
        maxlength: 150
    },
    size: { type: Number, required: true, min: 1, max: 10 * 1024 * 1024 }
}, { _id: false });

const teacherApplicationSchema = new mongoose.Schema({
    accountId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Register',
        select: false
    },
    username: { type: String, trim: true, default: '' },
    source: {
        type: String,
        enum: ['account_registration', 'public_enquiry'],
        required: true
    },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 16 },
    subject: { type: String, required: true, trim: true, maxlength: 100 },
    language: { type: String, required: true, trim: true, maxlength: 80 },
    message: { type: String, trim: true, maxlength: 2000, default: '' },
    currentSalary: { type: Number, min: 0, max: 1000000000, default: null },
    expectedSalary: { type: Number, required: true, min: 0.01, max: 1000000000 },
    resume: { type: resumeSchema, required: true },
    status: {
        type: String,
        enum: ['pending', 'accepted', 'rejected'],
        default: 'pending',
        required: true
    },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Register', default: null },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null }
}, { timestamps: true });

teacherApplicationSchema.index({ accountId: 1 }, { unique: true, sparse: true });
teacherApplicationSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('TeacherApplication', teacherApplicationSchema);
