const jwt = require('jsonwebtoken');
const { getMailSettings, sendEmail } = require('./enquiryMailer');

const CLAIM_TOKEN_PURPOSE = 'teacher-account-claim';
const CLAIM_TOKEN_LIFETIME = '30m';

function createTeacherAccountClaimToken(applicationId) {
    if (!process.env.JWT_SECRET) {
        throw new Error('Authentication is not configured.');
    }
    return jwt.sign(
        { purpose: CLAIM_TOKEN_PURPOSE },
        process.env.JWT_SECRET,
        { subject: String(applicationId), expiresIn: CLAIM_TOKEN_LIFETIME }
    );
}

function verifyTeacherAccountClaimToken(token) {
    if (typeof token !== 'string' || token.length > 2048 || !process.env.JWT_SECRET) {
        throw new Error('This teacher registration link is invalid or has expired.');
    }

    let claims;
    try {
        claims = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        throw new Error('This teacher registration link is invalid or has expired.');
    }

    if (claims.purpose !== CLAIM_TOKEN_PURPOSE || typeof claims.sub !== 'string') {
        throw new Error('This teacher registration link is invalid or has expired.');
    }
    return { applicationId: claims.sub };
}

async function sendTeacherAccountClaimEmail(application) {
    const settings = getMailSettings();
    const token = createTeacherAccountClaimToken(application._id);
    const claimUrl = new URL('/register', settings.frontendUrl);
    claimUrl.hash = new URLSearchParams({ teacherClaimToken: token }).toString();

    await sendEmail({
        to: application.email,
        subject: 'Create your Garvit teacher account',
        text: [
            `Hello ${application.name},`,
            '',
            'Your teacher enquiry has been approved. Use the link below to verify your email and create the account for your teacher dashboard:',
            claimUrl.toString(),
            '',
            'This link expires in 30 minutes. If you did not request a teacher account, you can ignore this email.'
        ].join('\n')
    });
}

module.exports = {
    createTeacherAccountClaimToken,
    sendTeacherAccountClaimEmail,
    verifyTeacherAccountClaimToken
};
