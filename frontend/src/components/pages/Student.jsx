import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountBalanceWallet, AccountCircle, KeyboardArrowDown, School, WavingHand } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import ThemeToggle from '../ThemeToggle.jsx';
import { apiRequest, apiRequestBlob } from '../api.js';
import { useAuth } from '../auth-context.js';
import Notes from '../layouts/Notes.jsx';
import Notifications from './Notifications.jsx';
import StudentProfile from './StudentProfile.jsx';
import './Dashboard.css';
import './Student.css';

const Student = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('dashboard');
    const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
    const profilePhotoUrlRef = useRef('');
    const [enrollments, setEnrollments] = useState({
        courses: [],
        batches: [],
        pendingCourses: [],
        pendingBatches: []
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [tuitionRequest, setTuitionRequest] = useState(null);
    const [tuitionRequestError, setTuitionRequestError] = useState('');
    const [isLoadingTuitionRequest, setIsLoadingTuitionRequest] = useState(true);
    const [studentFee, setStudentFee] = useState(null);
    const [isFeeSectionOpen, setIsFeeSectionOpen] = useState(false);
    const [upi, setUpi] = useState(null);
    const [feeLoading, setFeeLoading] = useState(true);
    const [feeError, setFeeError] = useState('');
    const [feeNotice, setFeeNotice] = useState('');
    const [paymentAmount, setPaymentAmount] = useState('');
    const [cashPaymentAmount, setCashPaymentAmount] = useState('');
    const [transactionReference, setTransactionReference] = useState('');
    const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
    const [isSubmittingCashPayment, setIsSubmittingCashPayment] = useState(false);
    const [paymentQr, setPaymentQr] = useState(null);
    const [isRefreshingTuitionAccess, setIsRefreshingTuitionAccess] = useState(false);

    const updateProfilePhoto = useCallback((blob) => {
        if (profilePhotoUrlRef.current) URL.revokeObjectURL(profilePhotoUrlRef.current);
        const url = blob ? URL.createObjectURL(blob) : '';
        profilePhotoUrlRef.current = url;
        setProfilePhotoUrl(url);
    }, []);

    const remaining = studentFee?.remaining ?? 0;
    const pendingAmount = studentFee?.payments
        ?.filter((payment) => payment.status === 'pending')
        .reduce((total, payment) => total + payment.amount, 0) ?? 0;
    const isTuitionPaymentLocked = isLoadingTuitionRequest
        || Boolean(tuitionRequest?.courses.length && tuitionRequest.status !== 'approved');
    const availableToPay = Math.max(0, isTuitionPaymentLocked ? 0 : remaining - pendingAmount);
    const amountNumber = Number(paymentAmount);
    const canGeneratePayment = Boolean(upi?.enabled && Number.isFinite(amountNumber) && amountNumber > 0 && amountNumber <= availableToPay);
    const cashAmountNumber = Number(cashPaymentAmount);
    const canSubmitCashPayment = Number.isFinite(cashAmountNumber) && cashAmountNumber > 0 && cashAmountNumber <= availableToPay;
    const upiIntent = canGeneratePayment
        ? `upi://pay?${new URLSearchParams({
            pa: upi.vpa,
            pn: upi.merchantName,
            am: amountNumber.toFixed(2),
            cu: 'INR',
            tn: 'Garvit Classes fee payment'
        }).toString()}`
        : '';
    useEffect(() => {
        apiRequest('/enrollments/mine')
            .then(setEnrollments)
            .catch((requestError) => setError(requestError.message))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        let isMounted = true;

        async function loadProfilePhoto() {
            const result = await apiRequest('/students/profile/photo');
            if (!result.photo) return;

            const blob = await apiRequestBlob('/students/profile/photo/file');
            if (!isMounted) return;
            const url = URL.createObjectURL(blob);
            if (profilePhotoUrlRef.current) URL.revokeObjectURL(profilePhotoUrlRef.current);
            profilePhotoUrlRef.current = url;
            setProfilePhotoUrl(url);
        }

        loadProfilePhoto().catch((requestError) => {
            if (isMounted) setError(requestError.message);
        });

        return () => {
            isMounted = false;
            if (profilePhotoUrlRef.current) URL.revokeObjectURL(profilePhotoUrlRef.current);
            profilePhotoUrlRef.current = '';
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/tuition-request/mine')
            .then((result) => {
                if (isMounted) setTuitionRequest(result);
            })
            .catch((requestError) => {
                if (isMounted) setTuitionRequestError(requestError.message);
            })
            .finally(() => {
                if (isMounted) setIsLoadingTuitionRequest(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/fees/mine')
            .then((result) => {
                if (!isMounted) return;
                setStudentFee(result.fee);
                setUpi(result.upi);
                if (result.fee && result.fee.remaining > 0) {
                    const pendingTotal = result.fee.payments
                        .filter((payment) => payment.status === 'pending')
                        .reduce((total, payment) => total + payment.amount, 0);
                    const amountAvailable = String(Math.max(0, result.fee.remaining - pendingTotal));
                    setPaymentAmount(amountAvailable);
                    setCashPaymentAmount(amountAvailable);
                }
            })
            .catch((requestError) => {
                if (isMounted) setFeeError(requestError.message);
            })
            .finally(() => {
                if (isMounted) setFeeLoading(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        if (!upiIntent) return () => {
            isMounted = false;
        };
        QRCode.toDataURL(upiIntent, { width: 220, margin: 2 })
            .then((image) => {
                if (isMounted) setPaymentQr({ intent: upiIntent, image });
            })
            .catch((qrError) => {
                if (isMounted) setFeeError(qrError.message || 'Could not create the UPI QR code.');
            });
        return () => {
            isMounted = false;
        };
    }, [upiIntent]);

    async function refreshTuitionAccess() {
        setError('');
        setIsRefreshingTuitionAccess(true);
        try {
            const [request, fees] = await Promise.all([
                apiRequest('/students/tuition-request/mine'),
                apiRequest('/students/fees/mine')
            ]);
            const result = await apiRequest('/enrollments/mine');
            setTuitionRequest(request);
            setEnrollments(result);
            setStudentFee(fees.fee);
            setUpi(fees.upi);
            if (fees.fee && fees.fee.remaining > 0) {
                const pendingTotal = fees.fee.payments
                    .filter((payment) => payment.status === 'pending')
                    .reduce((total, payment) => total + payment.amount, 0);
                const amountAvailable = String(Math.max(0, fees.fee.remaining - pendingTotal));
                setPaymentAmount(amountAvailable);
                setCashPaymentAmount(amountAvailable);
            }
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setIsRefreshingTuitionAccess(false);
        }
    }

    async function submitPaymentReference(event) {
        event.preventDefault();
        setFeeError('');
        setFeeNotice('');
        setIsSubmittingPayment(true);
        try {
            const result = await apiRequest('/students/fees/payments', {
                method: 'POST',
                body: JSON.stringify({ amount: paymentAmount, utr: transactionReference })
            });
            setStudentFee(result.fee);
            setTransactionReference('');
            setFeeNotice(result.message);
        } catch (requestError) {
            setFeeError(requestError.message);
        } finally {
            setIsSubmittingPayment(false);
        }
    }

    async function submitCashPayment(event) {
        event.preventDefault();
        setFeeError('');
        setFeeNotice('');
        setIsSubmittingCashPayment(true);
        try {
            const result = await apiRequest('/students/fees/payments', {
                method: 'POST',
                body: JSON.stringify({ amount: cashPaymentAmount, paymentMethod: 'cash' })
            });
            setStudentFee(result.fee);
            setCashPaymentAmount('');
            setFeeNotice(result.message);
        } catch (requestError) {
            setFeeError(requestError.message);
        } finally {
            setIsSubmittingCashPayment(false);
        }
    }

    return (
        <>
            <ThemeToggle />
            <div className="student-page">
                <header>
                    <div className="dashboard-welcome">
                        <span className="dashboard-kicker"><School /> STUDENT WORKSPACE</span>
                        <h1>Welcome back, {user?.username || 'learner'} <WavingHand className="welcome-wave" /></h1>
                        <p>Your courses, batches and notes are all in one place.</p>
                    </div>
                    <button
                        className="dashboard-header-icon student-profile-trigger"
                        type="button"
                        aria-label="Open student profile"
                        aria-pressed={activeTab === 'profile'}
                        title="Profile"
                        onClick={() => setActiveTab('profile')}
                    >
                        {profilePhotoUrl
                            ? <img src={profilePhotoUrl} alt="" />
                            : <AccountCircle />}
                    </button>
                </header>
                <nav className="dashboard-tabs" aria-label="Student dashboard sections">
                    <button type="button" aria-pressed={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')}>Dashboard</button>
                    <button type="button" aria-pressed={activeTab === 'notifications'} onClick={() => setActiveTab('notifications')}>Notifications</button>
                </nav>
                {error && <p className="student-data-error" role="alert">{error}</p>}
                {activeTab === 'notifications' ? <Notifications role="student" /> : activeTab === 'profile' ? (
                    <main><StudentProfile onPhotoUpdated={updateProfilePhoto} /></main>
                ) : <main>
                    <section className="student-courses">
                        <div className="student-section-heading">
                            <h2><span className="section-icon icon-yellow"><AccountCircle /></span>My courses</h2>
                            <Link to="/allcourses">Explore courses</Link>
                        </div>
                        {loading ? <p>Loading your courses…</p> : enrollments.courses.length ? (
                            <div className="student-learning-list">
                                {enrollments.courses.map((course) => (
                                    <Link
                                        className="student-learning-card student-learning-card-link"
                                        key={course._id}
                                        to={`/courses/${encodeURIComponent(course._id)}`}
                                    >
                                        <p>COURSE {course.course_id}</p>
                                        <h3>{course.course_name}</h3>
                                        <span>{course.course_duration}</span>
                                        <span className="student-course-open">Open course and notes</span>
                                    </Link>
                                ))}
                            </div>
                        ) : <p className="student-empty">You haven’t enrolled in a course yet. Browse courses to get started.</p>}
                    </section>
                    <section className="student-batches">
                        <div className="student-section-heading">
                            <h2><span className="section-icon icon-yellow"><WavingHand /></span>My batches</h2>
                            <Link to="/allbatches">Explore batches</Link>
                        </div>
                        {loading ? <p>Loading your batches…</p> : enrollments.batches.length ? (
                            <div className="student-learning-list">
                                {enrollments.batches.map((batch) => (
                                    <article className="student-learning-card" key={batch._id}>
                                        <p>BATCH {batch.batch_id}</p>
                                        <h3>{batch.batch_name}</h3>
                                        <span>{batch.batch_duration} · {batch.batch_language} · {batch.batch_teacher}</span>
                                    </article>
                                ))}
                            </div>
                        ) : <p className="student-empty">You haven’t enrolled in a batch yet.</p>}
                    </section>
                    <section className="student-tuition-request">
                        <div className="student-section-heading">
                            <h2><span className="section-icon icon-yellow"><School /></span>My tuition request</h2>
                            <Link to="/allcourses">Explore courses</Link>
                        </div>
                        {tuitionRequestError && <p className="student-data-error" role="alert">{tuitionRequestError}</p>}
                        {isLoadingTuitionRequest ? <p>Loading your tuition request…</p> : !tuitionRequest?.courses.length ? (
                            <p className="student-empty">You haven’t requested tuition courses yet. Explore courses to get started.</p>
                        ) : (
                            <>
                                <p className="student-tuition-class">Class: {tuitionRequest.tuitionClass}</p>
                                <p className={`student-tuition-status student-tuition-status-${tuitionRequest.status || 'pending'}`}>
                                    Request status: {tuitionRequest.status || 'pending'}
                                </p>
                                <button
                                    className="student-tuition-action"
                                    type="button"
                                    onClick={refreshTuitionAccess}
                                    disabled={isRefreshingTuitionAccess}
                                >
                                    {isRefreshingTuitionAccess ? 'Refreshing…' : 'Refresh tuition fee and course access'}
                                </button>
                                <div className="student-learning-list">
                                    {tuitionRequest.courses.map((course) => {
                                        const isEnrolled = enrollments.courses.some((enrolledCourse) => enrolledCourse._id === course._id);
                                        const pendingPayment = (enrollments.pendingCourses ?? []).find((payment) => String(payment.itemId) === course._id);
                                        const fee = Number(course.course_fee ?? 0);
                                        const pendingTuitionPayment = studentFee?.payments?.some((payment) => payment.status === 'pending');
                                        return (
                                            <article className="student-learning-card" key={course._id}>
                                                <p>COURSE {course.course_id}</p>
                                                <h3>{course.course_name}</h3>
                                                <span>{course.course_class || tuitionRequest.tuitionClass}{course.course_subject ? ` · ${course.course_subject}` : ''}</span>
                                                {loading || error ? (
                                                    <p className="student-tuition-course-status">
                                                        {loading
                                                            ? 'Checking enrollment and payment status…'
                                                            : 'Could not verify enrollment and payment status. Refresh before continuing.'}
                                                    </p>
                                                ) : tuitionRequest.status !== 'approved' ? (
                                                    <p className="student-tuition-course-status">
                                                        {tuitionRequest.status === 'rejected'
                                                            ? 'Tuition request rejected; enrollment is unavailable.'
                                                            : 'Waiting for an administrator to approve this tuition request.'}
                                                    </p>
                                                ) : isEnrolled ? (
                                                    <p className="student-tuition-course-status student-tuition-course-active">
                                                        Enrolled — this course and its notes are available.
                                                    </p>
                                                ) : pendingPayment ? (
                                                    <p className="student-tuition-course-status">
                                                        {pendingPayment.paymentMethod === 'cash'
                                                            ? `Cash payment of ₹${Number(pendingPayment.amount).toLocaleString('en-IN')} recorded; waiting for the owner to confirm receipt.`
                                                            : `Payment of ₹${Number(pendingPayment.amount).toLocaleString('en-IN')} submitted; waiting for administrator verification.`}
                                                    </p>
                                                ) : (
                                                    <p className="student-tuition-course-status">
                                                        Course fee: ₹{fee.toLocaleString('en-IN')}.{' '}
                                                        {pendingTuitionPayment
                                                            ? 'Your tuition payment is waiting for admin confirmation.'
                                                            : studentFee?.remaining > 0
                                                                ? `Pay the combined tuition balance of ₹${Number(studentFee.remaining).toLocaleString('en-IN')} in Fees and payments below.`
                                                                : studentFee && studentFee.remaining <= 0
                                                                    ? 'Tuition fee paid in full. Refresh course access if this course is not shown under My courses.'
                                                                    : 'Your combined tuition fee will appear in Fees and payments after approval.'}
                                                    </p>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                                {tuitionRequest.status === 'approved' && (
                                    <a className="student-tuition-action" href="#student-fees" onClick={() => setIsFeeSectionOpen(true)}>Go to tuition fees and payments</a>
                                )}
                                <p className="student-tuition-help">Fees for your selected courses are combined after approval. Pay the total in Fees and payments; your selected courses and notes unlock after the full balance is confirmed.</p>
                            </>
                        )}
                    </section>
                    <section className="student-notes">
                        <div className="student-section-heading">
                            <h2><span className="section-icon icon-yellow"><AccountCircle /></span>Notes for my courses</h2>
                            <Link to="/notes">Browse notes</Link>
                        </div>
                        <Notes compact key={enrollments.courses.map((course) => course._id).join(':')} />
                    </section>
                    <section className="student-fee" id="student-fees">
                        <h2>
                            <button
                                className="student-fee-toggle"
                                type="button"
                                aria-expanded={isFeeSectionOpen}
                                aria-controls="student-fee-content"
                                onClick={() => setIsFeeSectionOpen((isOpen) => !isOpen)}
                            >
                                <span className="student-fee-toggle-title">
                                    <span className="section-icon icon-yellow"><AccountBalanceWallet /></span>
                                    Tuition fees and payments
                                </span>
                                <KeyboardArrowDown className="student-fee-toggle-arrow" aria-hidden="true" />
                            </button>
                        </h2>
                        <div className="student-fee-content" id="student-fee-content" hidden={!isFeeSectionOpen}>
                            {feeError && <p className="student-data-error" role="alert">{feeError}</p>}
                            {feeNotice && <p className="student-payment-notice" role="status">{feeNotice}</p>}
                            {feeLoading ? <p>Loading your fee details…</p> : !studentFee ? (
                                <p>{tuitionRequest?.courses.length && tuitionRequest.status !== 'approved'
                                    ? 'Your selected-course fee will be set after an administrator approves your tuition request.'
                                    : 'Your tuition fee has not been set yet. Please contact the administrator.'}</p>
                            ) : (
                                <>
                                <div className="student-fee-summary">
                                    <div><span>Total fee</span><strong>₹{Number(studentFee.totalFee).toLocaleString('en-IN')}</strong></div>
                                    <div><span>Paid</span><strong>₹{Number(studentFee.paidAmount).toLocaleString('en-IN')}</strong></div>
                                    <div><span>Balance due</span><strong>₹{Number(remaining).toLocaleString('en-IN')}</strong></div>
                                </div>
                                {isTuitionPaymentLocked && (
                                    <p className="student-payment-instructions">Payment opens after an administrator approves your selected courses.</p>
                                )}
                                {availableToPay > 0 && (
                                    <div className="student-upi-payment">
                                        <h3>Pay with your UPI app</h3>
                                        {!upi?.enabled ? (
                                            <p>UPI payment is not available yet. Please contact the administrator.</p>
                                        ) : (
                                            <>
                                                <label className="student-payment-amount">
                                                    Amount to pay (₹), up to ₹{Number(availableToPay).toLocaleString('en-IN')} available
                                                    <input
                                                        type="number"
                                                        min="0.01"
                                                        max={availableToPay}
                                                        step="0.01"
                                                        value={paymentAmount}
                                                        onChange={(event) => setPaymentAmount(event.target.value)}
                                                    />
                                                </label>
                                                {paymentQr?.intent === upiIntent && (
                                                    <div className="student-payment-qr">
                                                        <img src={paymentQr.image} alt={`UPI payment QR for ₹${amountNumber.toFixed(2)}`} />
                                                        <span>Scan with any UPI app</span>
                                                    </div>
                                                )}
                                                {upiIntent ? (
                                                    <a className="student-upi-link" href={upiIntent}>Open UPI app</a>
                                                ) : <p className="student-payment-instructions">Enter an amount within your remaining balance to continue.</p>}
                                                <p className="student-payment-instructions">
                                                    After paying, enter the transaction reference (UTR) below. Your balance changes only after an administrator verifies the payment.
                                                </p>
                                                <form className="student-payment-form" onSubmit={submitPaymentReference}>
                                                    <label>
                                                        UPI transaction reference (UTR)
                                                        <input
                                                            type="text"
                                                            value={transactionReference}
                                                            onChange={(event) => setTransactionReference(event.target.value)}
                                                            minLength="6"
                                                            maxLength="80"
                                                            pattern="[A-Za-z0-9/-]{6,80}"
                                                            autoComplete="off"
                                                            required
                                                        />
                                                    </label>
                                                    <button type="submit" disabled={isSubmittingPayment || !canGeneratePayment}>
                                                        {isSubmittingPayment ? 'Submitting…' : 'Submit payment reference'}
                                                    </button>
                                                </form>
                                            </>
                                        )}
                                    </div>
                                )}
                                {availableToPay > 0 && (
                                    <div className="student-cash-payment">
                                        <h3>Pay cash to the owner</h3>
                                        <p>Hand the cash to the owner first. Submit this only after you have paid; the owner will confirm receipt before your balance is updated.</p>
                                        <form className="student-payment-form" onSubmit={submitCashPayment}>
                                            <label className="student-payment-amount">
                                                Cash amount (₹), up to ₹{Number(availableToPay).toLocaleString('en-IN')} available
                                                <input
                                                    type="number"
                                                    min="0.01"
                                                    max={availableToPay}
                                                    step="0.01"
                                                    value={cashPaymentAmount}
                                                    onChange={(event) => setCashPaymentAmount(event.target.value)}
                                                    required
                                                />
                                            </label>
                                            <button type="submit" disabled={isSubmittingCashPayment || !canSubmitCashPayment}>
                                                {isSubmittingCashPayment ? 'Submitting…' : 'Record cash payment'}
                                            </button>
                                        </form>
                                    </div>
                                )}
                                <div className="student-payment-history">
                                    <h3>Payment history</h3>
                                    {studentFee.payments.length ? (
                                        <ul>
                                            {studentFee.payments.map((payment) => (
                                                <li key={payment._id}>
                                                    <span>₹{Number(payment.amount).toLocaleString('en-IN')} · {payment.paymentMethod === 'cash' ? 'Cash' : `UPI · ${payment.utr}`}</span>
                                                    <strong className={`payment-status payment-status-${payment.status}`}>{payment.status}</strong>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : <p>No payments submitted.</p>}
                                </div>
                                </>
                            )}
                        </div>
                    </section>
                </main>}
            </div>
        </>
    );
};

export default Student;
