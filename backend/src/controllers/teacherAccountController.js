const Register = require('../models/register');
const Teacher = require('../models/teacher');
const { validateTeacherContact } = require('../schemas/registerSchema');

async function getMyTeacherAccount(req, res) {
    try {
        const account = await Register.findOne({ _id: req.auth.userId, role: 'teacher' })
            .select('username +phone +upiVpa')
            .lean();
        if (!account) return res.status(404).json({ error: 'Teacher account not found.' });
        return res.json({
            username: account.username,
            phone: account.phone || '',
            upiVpa: account.upiVpa || ''
        });
    } catch (error) {
        console.error('Could not load teacher contact details:', error);
        return res.status(500).json({ error: 'Could not load your contact details.' });
    }
}

async function updateMyTeacherAccount(req, res) {
    const validation = validateTeacherContact(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error });

    try {
        const account = await Register.findOneAndUpdate(
            { _id: req.auth.userId, role: 'teacher' },
            { $set: validation.value },
            { returnDocument: 'after', runValidators: true }
        )
            .select('username +phone +upiVpa')
            .lean();
        if (!account) return res.status(404).json({ error: 'Teacher account not found.' });
        try {
            await Teacher.updateOne(
                { accountId: account._id },
                { $set: { upiVpa: account.upiVpa || '' } }
            );
        } catch (syncError) {
            console.error('Teacher UPI ID was saved but could not be synced to the salary profile:', syncError);
            return res.status(500).json({
                error: 'Your account details were saved, but the salary profile could not be updated. Contact the administrator.'
            });
        }
        return res.json({
            message: 'Your contact and payment details have been saved.',
            username: account.username,
            phone: account.phone || '',
            upiVpa: account.upiVpa || ''
        });
    } catch (error) {
        console.error('Could not update teacher contact details:', error);
        return res.status(500).json({ error: 'Could not save your contact details.' });
    }
}

module.exports = { getMyTeacherAccount, updateMyTeacherAccount };
