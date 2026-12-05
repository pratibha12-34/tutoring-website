import { LockOpen, PersonOutlineOutlined, EmailOutlined, LockOutlined, SchoolOutlined, Visibility, VisibilityOff } from '@mui/icons-material';
import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import ThemeToggle from '../ThemeToggle.jsx';
import { API_BASE, apiRequest } from '../api.js';
import { MAX_TEACHER_RESUME_BYTES, uploadTeacherResume } from '../fileUploads.js';
import ForgotPasswordHelp from '../ForgotPasswordHelp.jsx';
import './Login.css';

const Register = () => {
    const [searchParams] = useSearchParams();
    const claimHash = typeof window === 'undefined' ? '' : window.location.hash;
    const claimToken = searchParams.get('teacherClaimToken')
        || new URLSearchParams(claimHash.slice(1)).get('teacherClaimToken')
        || '';
    const claimMode = Boolean(claimToken);
    const [form, setForm] = useState({
        username: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: '',
        phone: '',
        upiVpa: '',
        fullName: '',
        subject: '',
        language: '',
        currentSalary: '',
        expectedSalary: '',
        resumeFile: null,
        wantsTuition: false,
        tuitionClass: '',
        tuitionCourseIds: []
    });
    const [courses, setCourses] = useState([]);
    const [isLoadingCourses, setIsLoadingCourses] = useState(false);
    const [courseLoadError, setCourseLoadError] = useState('');
    const [error, setError] = useState('');
    const [usernameError, setUsernameError] = useState('');
    const [success, setSuccess] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isUploadingResume, setIsUploadingResume] = useState(false);
    const [claimResult, setClaimResult] = useState(null);
    const claimDetails = claimResult?.token === claimToken ? claimResult.details : null;
    const [claimRequestOpen, setClaimRequestOpen] = useState(searchParams.get('claim') === 'teacher');
    const [claimEmail, setClaimEmail] = useState('');
    const [claimRequestMessage, setClaimRequestMessage] = useState('');
    const [claimRequestError, setClaimRequestError] = useState('');
    const [isRequestingClaimLink, setIsRequestingClaimLink] = useState(false);
    const [passwordVisibility, setPasswordVisibility] = useState({
        password: false,
        confirmPassword: false
    });

    useEffect(() => {
        if (!claimToken) return undefined;

        let isMounted = true;
        apiRequest('/teacher-applications/claim/verify', {
            method: 'POST',
            body: JSON.stringify({ token: claimToken })
        })
            .then((details) => {
                if (!isMounted) return;
                setClaimResult({ token: claimToken, details });
                setForm((current) => ({ ...current, email: details.email }));
                setError('');
            })
            .catch((requestError) => {
                if (isMounted) setError(requestError.message);
            });

        return () => {
            isMounted = false;
        };
    }, [claimToken]);

    useEffect(() => {
        if (form.role !== 'student' || !form.wantsTuition) return undefined;

        let isMounted = true;
        apiRequest('/allcourses')
            .then((result) => {
                if (isMounted) setCourses(result);
            })
            .catch((requestError) => {
                if (isMounted) setCourseLoadError(requestError.message);
            })
            .finally(() => {
                if (isMounted) setIsLoadingCourses(false);
            });

        return () => {
            isMounted = false;
        };
    }, [form.role, form.wantsTuition]);

    function togglePasswordVisibility(field) {
        setPasswordVisibility((current) => ({ ...current, [field]: !current[field] }));
    }

    function handleResumeSelection(event) {
        const file = event.target.files?.[0] || null;
        if (file && (file.size <= 0 || file.size > MAX_TEACHER_RESUME_BYTES)) {
            setError('Choose a non-empty file that is no larger than 4 MB.');
            event.target.value = '';
            setForm((current) => ({ ...current, resumeFile: null }));
            return;
        }
        setError('');
        setForm((current) => ({ ...current, resumeFile: file }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setUsernameError('');
        setSuccess('');

        const username = form.username.trim();
        const email = form.email.trim();
        if (username.length < 3) {
            setUsernameError('Username must be at least 3 characters long.');
            return;
        }
        if (form.password.length < 8) {
            setError('Password must be at least 8 characters long.');
            return;
        }
        if (form.password !== form.confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        if (claimMode) {
            if (!claimDetails) {
                setError('This teacher registration link could not be verified. Request a new link or contact the administrator.');
                return;
            }
            setIsSubmitting(true);
            try {
                const result = await apiRequest('/register/teacher-claim', {
                    method: 'POST',
                    body: JSON.stringify({
                        token: claimToken,
                        username,
                        password: form.password
                    })
                });
                setSuccess(result.message || 'Your approved teacher account is ready. You can now sign in.');
            } catch (requestError) {
                setError(requestError instanceof Error ? requestError.message : 'Unable to create your teacher account. Please try again.');
            } finally {
                setIsSubmitting(false);
            }
            return;
        }
        if (!['student', 'teacher'].includes(form.role)) {
            setError('Choose Student or Teacher as your account type.');
            return;
        }
        if (form.role === 'teacher' && !form.phone.trim()) {
            setError('Enter your phone number to create a teacher account.');
            return;
        }
        if (form.role === 'teacher' && (!form.fullName.trim() || !form.subject.trim()
            || !form.language.trim() || !form.expectedSalary || !form.resumeFile)) {
            setError('Complete your teacher application details and attach a resume.');
            return;
        }
        if (form.role === 'teacher' && (!Number.isFinite(Number(form.expectedSalary))
            || Number(form.expectedSalary) <= 0
            || (form.currentSalary && (!Number.isFinite(Number(form.currentSalary)) || Number(form.currentSalary) < 0)))) {
            setError('Enter a valid expected salary and, if provided, a valid current salary.');
            return;
        }
        if (form.role === 'student' && form.wantsTuition
            && (!form.tuitionClass.trim() || form.tuitionCourseIds.length === 0)) {
            setError('Enter your class and select at least one course for your tuition request.');
            return;
        }

        setIsSubmitting(true);
        try {
            let resume = null;
            if (form.role === 'teacher') {
                setIsUploadingResume(true);
                resume = await uploadTeacherResume(form.resumeFile);
                setIsUploadingResume(false);
            }
            const response = await fetch(`${API_BASE}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username,
                    email,
                    password: form.password,
                    role: form.role,
                    ...(form.role === 'teacher' ? {
                        phone: form.phone,
                        upiVpa: form.upiVpa,
                        fullName: form.fullName,
                        subject: form.subject,
                        language: form.language,
                        currentSalary: form.currentSalary,
                        expectedSalary: form.expectedSalary,
                        resume
                    } : {}),
                    ...(form.role === 'student' && form.wantsTuition ? {
                        tuitionClass: form.tuitionClass,
                        tuitionCourseIds: form.tuitionCourseIds
                    } : {})
                })
            });
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                throw new Error(response.ok
                    ? 'The server returned an unexpected response.'
                    : `Could not create your account (HTTP ${response.status}). Check that the backend is running.`);
            }

            const result = await response.json();
            if (!response.ok) {
                if (result.field === 'username') {
                    setUsernameError(result.error || 'This username is already taken. Please choose another username.');
                    return;
                }
                throw new Error(result.error || 'Could not create your account.');
            }

            setForm({
                username: '',
                email: '',
                password: '',
                confirmPassword: '',
                role: '',
                phone: '',
                upiVpa: '',
                fullName: '',
                subject: '',
                language: '',
                currentSalary: '',
                expectedSalary: '',
                resumeFile: null,
                wantsTuition: false,
                tuitionClass: '',
                tuitionCourseIds: []
            });
            setSuccess(result.message || 'Account created. You can now sign in.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to create your account. Please try again.');
        } finally {
            setIsUploadingResume(false);
            setIsSubmitting(false);
        }
    }

    async function handleClaimLinkRequest(event) {
        event.preventDefault();
        setClaimRequestError('');
        setClaimRequestMessage('');
        setIsRequestingClaimLink(true);
        try {
            const result = await apiRequest('/teacher-applications/claim-link', {
                method: 'POST',
                body: JSON.stringify({ email: claimEmail.trim() })
            });
            setClaimRequestMessage(result.message);
        } catch (requestError) {
            setClaimRequestError(requestError instanceof Error ? requestError.message : 'Unable to request a verification link. Please try again.');
        } finally {
            setIsRequestingClaimLink(false);
        }
    }

    return(
        <div className="login-page register-page">
            <div className="auth-topbar">
                <Link className="auth-brand" to="/"><span className="auth-brand-logo"><img src="/assests/logo1.jpeg" alt="" /></span>Gar<span>vit</span></Link>
                <ThemeToggle />
            </div>
            <div className="auth-card">
                <header className="auth-heading">
                    <span className="auth-heading-icon register-heading-icon"><LockOpen /></span>
                    <p className="auth-eyebrow">YOUR NEXT CHAPTER</p>
                    <h1>{claimMode ? 'Finish setting up your account.' : 'Make a little room to grow.'}</h1>
                    <p>{claimMode
                        ? 'Your approved teacher application is ready. Create a username and password to access your dashboard.'
                        : 'Create your account and start learning with Garvit.'}</p>
                </header>
                <form onSubmit={handleSubmit}>
                    <label htmlFor="register-name">Username
                        <span className="auth-input-wrap"><PersonOutlineOutlined /><input type="text" id="register-name" name="username" placeholder="Choose a username" autoComplete="username" minLength={3} maxLength={32} value={form.username} aria-invalid={Boolean(usernameError)} aria-describedby={usernameError ? 'register-username-error' : undefined} onChange={(event) => {
                            setForm((current) => ({ ...current, username: event.target.value }));
                            setUsernameError('');
                        }} required /></span>
                        {usernameError && <span className="registration-tuition-error" id="register-username-error" role="alert">{usernameError}</span>}
                    </label>
                    <label htmlFor="register-email">Email address
                        <span className="auth-input-wrap"><EmailOutlined /><input type="email" id="register-email" name="email" placeholder="you@example.com" autoComplete="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} readOnly={claimMode} required /></span>
                    </label>
                    {!claimMode && <label htmlFor="register-role">Account type
                        <span className="auth-input-wrap auth-select-wrap"><SchoolOutlined />
                            <select id="register-role" name="role" value={form.role} onChange={(event) => setForm((current) => ({
                                ...current,
                                role: event.target.value,
                                phone: '',
                                upiVpa: '',
                                fullName: '',
                                subject: '',
                                language: '',
                                currentSalary: '',
                                expectedSalary: '',
                                resumeFile: null,
                                wantsTuition: false,
                                tuitionClass: '',
                                tuitionCourseIds: []
                            }))} required>
                                <option value="" disabled>Select your role</option>
                                <option value="student">Student</option>
                                <option value="teacher">Teacher</option>
                            </select>
                        </span>
                    </label>}
                    {!claimMode && form.role === 'teacher' && (
                        <fieldset className="registration-tuition teacher-registration-details">
                            <legend>Teacher application</legend>
                            <label htmlFor="register-teacher-full-name">Full name
                                <input
                                    className="registration-tuition-class"
                                    type="text"
                                    id="register-teacher-full-name"
                                    name="fullName"
                                    autoComplete="name"
                                    maxLength={100}
                                    value={form.fullName}
                                    onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
                                    required
                                />
                            </label>
                            <label htmlFor="register-teacher-phone">Phone number
                                <input
                                    className="registration-tuition-class"
                                    type="tel"
                                    id="register-teacher-phone"
                                    name="phone"
                                    autoComplete="tel"
                                    maxLength={20}
                                    placeholder="+91 9876543210"
                                    value={form.phone}
                                    onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                                    required
                                />
                            </label>
                            <label htmlFor="register-teacher-subject">Subject you teach
                                <input
                                    className="registration-tuition-class"
                                    type="text"
                                    id="register-teacher-subject"
                                    name="subject"
                                    maxLength={100}
                                    value={form.subject}
                                    onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))}
                                    required
                                />
                            </label>
                            <label htmlFor="register-teacher-language">Teaching language
                                <input
                                    className="registration-tuition-class"
                                    type="text"
                                    id="register-teacher-language"
                                    name="language"
                                    maxLength={80}
                                    value={form.language}
                                    onChange={(event) => setForm((current) => ({ ...current, language: event.target.value }))}
                                    required
                                />
                            </label>
                            <label htmlFor="register-teacher-current-salary">Current monthly salary <span>(optional)</span>
                                <input
                                    className="registration-tuition-class"
                                    type="number"
                                    id="register-teacher-current-salary"
                                    name="currentSalary"
                                    min="0"
                                    step="0.01"
                                    value={form.currentSalary}
                                    onChange={(event) => setForm((current) => ({ ...current, currentSalary: event.target.value }))}
                                />
                            </label>
                            <label htmlFor="register-teacher-expected-salary">Expected monthly salary
                                <input
                                    className="registration-tuition-class"
                                    type="number"
                                    id="register-teacher-expected-salary"
                                    name="expectedSalary"
                                    min="0.01"
                                    step="0.01"
                                    value={form.expectedSalary}
                                    onChange={(event) => setForm((current) => ({ ...current, expectedSalary: event.target.value }))}
                                    required
                                />
                            </label>
                            <label htmlFor="register-teacher-resume">Resume (any file format; max 4 MB)
                                <input
                                    className="registration-tuition-class"
                                    type="file"
                                    id="register-teacher-resume"
                                    name="resume"
                                    onChange={handleResumeSelection}
                                    required
                                />
                            </label>
                            {form.resumeFile && <span className="registration-tuition-note">Selected: {form.resumeFile.name} ({(form.resumeFile.size / (1024 * 1024)).toFixed(2)} MB)</span>}
                            <p className="registration-tuition-note">Your resume is uploaded securely when you submit your teacher registration.</p>
                            <label htmlFor="register-teacher-upi">UPI ID <span>(optional)</span>
                                <input
                                    className="registration-tuition-class"
                                    type="text"
                                    id="register-teacher-upi"
                                    name="upiVpa"
                                    autoComplete="off"
                                    maxLength={100}
                                    placeholder="name@bank"
                                    value={form.upiVpa}
                                    onChange={(event) => setForm((current) => ({ ...current, upiVpa: event.target.value }))}
                                />
                            </label>
                            <p className="registration-tuition-note">Your application will be reviewed by an administrator. You can sign in to check its status; teaching features unlock after approval. If you do not have a UPI ID now, you can add it later.</p>
                        </fieldset>
                    )}
                    {!claimMode && form.role === 'student' && (
                        <fieldset className="registration-tuition">
                            <legend>Tuition request</legend>
                            <p className="registration-tuition-question">Would you like to request tuition?</p>
                            <div className="registration-tuition-options">
                                {[
                                    { value: true, label: 'Yes, I want tuition' },
                                    { value: false, label: 'No, not right now' }
                                ].map((option) => (
                                    <label className="registration-tuition-opt-in" key={option.label}>
                                        <input
                                            type="radio"
                                            name="wantsTuition"
                                            value={String(option.value)}
                                            checked={form.wantsTuition === option.value}
                                            onChange={() => {
                                                setIsLoadingCourses(option.value);
                                                setCourseLoadError('');
                                                setForm((current) => ({
                                                    ...current,
                                                    wantsTuition: option.value,
                                                    tuitionClass: option.value ? current.tuitionClass : '',
                                                    tuitionCourseIds: option.value ? current.tuitionCourseIds : []
                                                }));
                                            }}
                                        />
                                        {option.label}
                                    </label>
                                ))}
                            </div>
                            {form.wantsTuition && (
                                <>
                                    <label htmlFor="tuition-class">Your class
                                        <input
                                            className="registration-tuition-class"
                                            type="text"
                                            id="tuition-class"
                                            maxLength={80}
                                            placeholder="e.g. Class 10"
                                            value={form.tuitionClass}
                                            onChange={(event) => setForm((current) => ({ ...current, tuitionClass: event.target.value }))}
                                            required
                                        />
                                    </label>
                                    <div className="registration-tuition-courses">
                                        <p>Select the courses you want tuition for</p>
                                        {isLoadingCourses ? <span>Loading courses…</span> : courseLoadError ? (
                                            <span className="registration-tuition-error" role="alert">{courseLoadError}</span>
                                        ) : courses.length === 0 ? <span>No courses are available yet.</span> : courses.map((course) => (
                                            <label key={course._id}>
                                                <input
                                                    type="checkbox"
                                                    checked={form.tuitionCourseIds.includes(course._id)}
                                                    onChange={(event) => setForm((current) => ({
                                                        ...current,
                                                        tuitionCourseIds: event.target.checked
                                                            ? [...current.tuitionCourseIds, course._id]
                                                            : current.tuitionCourseIds.filter((id) => id !== course._id)
                                                    }))}
                                                />
                                                <span>{course.course_name}{course.course_class ? ` · ${course.course_class}` : ''}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <p className="registration-tuition-note">Your selected courses will be sent to the administrator for review. Enrollment and any required payment happen separately.</p>
                                </>
                            )}
                        </fieldset>
                    )}
                    <label htmlFor="register-password">Password
                        <span className="auth-input-wrap"><LockOutlined /><input type={passwordVisibility.password ? 'text' : 'password'} id="register-password" name="password" placeholder="Create a password (at least 8 characters)" autoComplete="new-password" minLength={8} value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} required />
                            <button className="password-visibility-toggle" type="button" aria-label={passwordVisibility.password ? 'Hide password' : 'Show password'} aria-pressed={passwordVisibility.password} onClick={() => togglePasswordVisibility('password')}>
                                {passwordVisibility.password ? <VisibilityOff /> : <Visibility />}
                            </button>
                        </span>
                    </label>
                    <label htmlFor="register-confirm-password">Confirm password
                        <span className="auth-input-wrap"><LockOutlined /><input type={passwordVisibility.confirmPassword ? 'text' : 'password'} id="register-confirm-password" name="confirmPassword" placeholder="Enter your password again" autoComplete="new-password" minLength={8} value={form.confirmPassword} onChange={(event) => setForm((current) => ({ ...current, confirmPassword: event.target.value }))} required />
                            <button className="password-visibility-toggle" type="button" aria-label={passwordVisibility.confirmPassword ? 'Hide confirm password' : 'Show confirm password'} aria-pressed={passwordVisibility.confirmPassword} onClick={() => togglePasswordVisibility('confirmPassword')}>
                                {passwordVisibility.confirmPassword ? <VisibilityOff /> : <Visibility />}
                            </button>
                        </span>
                    </label>
                    {!claimMode && <ForgotPasswordHelp />}
                    {claimMode && !claimDetails && !error && <p className="registration-tuition-note" role="status">Verifying your approved teacher application…</p>}
                    {claimMode && claimDetails && <p className="registration-tuition-note">Verified application for {claimDetails.name}. Your account will use the approved teacher profile already on file.</p>}
                    <button type="submit" disabled={isSubmitting || (claimMode && !claimDetails)}>
                        {isUploadingResume ? 'Uploading resume…' : isSubmitting
                            ? 'Creating account…'
                            : claimMode ? 'Create teacher account' : 'Create account'} <LockOpen />
                    </button>
                </form>
                {error && <p role="alert">{error}</p>}
                {success && <p role="status">{success} <Link to="/login">Sign in <span aria-hidden="true">→</span></Link></p>}
                {!success && !claimMode && (
                    <section className="teacher-account-claim">
                        {!claimRequestOpen ? (
                            <p className="auth-switch">
                                Already have an approved teacher enquiry?{' '}
                                <button
                                    className="teacher-claim-toggle"
                                    type="button"
                                    onClick={() => {
                                        setClaimEmail(form.email);
                                        setClaimRequestOpen(true);
                                    }}
                                >
                                    Claim your teacher account
                                </button>
                            </p>
                        ) : (
                            <form className="teacher-claim-link-form" onSubmit={handleClaimLinkRequest}>
                                <p className="registration-tuition-note">Enter the same email used for your approved teacher enquiry. We will email you a secure account setup link.</p>
                                <label htmlFor="teacher-claim-email">Approved application email
                                    <span className="auth-input-wrap"><EmailOutlined /><input
                                        type="email"
                                        id="teacher-claim-email"
                                        autoComplete="email"
                                        value={claimEmail}
                                        onChange={(event) => setClaimEmail(event.target.value)}
                                        required
                                    /></span>
                                </label>
                                <button type="submit" disabled={isRequestingClaimLink}>
                                    {isRequestingClaimLink ? 'Sending link…' : 'Send verification link'} <EmailOutlined />
                                </button>
                                <button className="teacher-claim-cancel" type="button" onClick={() => setClaimRequestOpen(false)}>Cancel</button>
                                {claimRequestMessage && <p role="status">{claimRequestMessage}</p>}
                                {claimRequestError && <p role="alert">{claimRequestError}</p>}
                            </form>
                        )}
                        <p className="auth-switch">Already have an account? <Link to="/login">Sign in <span aria-hidden="true">→</span></Link></p>
                    </section>
                )}
                {!success && claimMode && error && (
                    <p className="auth-switch">
                        Need a fresh verification link? <Link to="/register?claim=teacher" onClick={() => setError('')}>Request another link</Link>
                    </p>
                )}
            </div>
            <p className="auth-footer">A brighter way to learn, one step at a time.</p>
        </div>
    )
}
 
export default Register