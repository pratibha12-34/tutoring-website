import Teacher_sal from "../layouts/Teacher_salary.jsx";
import { AccountBalanceWallet, Groups, School, SpaceDashboard, Visibility, VisibilityOff } from '@mui/icons-material';
import ThemeToggle from '../ThemeToggle.jsx';
import { AddCircle, ArrowDropDown, Delete, Edit } from '@mui/icons-material';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api.js';
import ForgotPasswordHelp from '../ForgotPasswordHelp.jsx';
import Enquiries from './Enquiries.jsx';
import Notifications from './Notifications.jsx';
import PlayArenaManagement from './PlayArenaManagement.jsx';
import './Dashboard.css';
import './admin.css';

const Admin = () => {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [searchParams, setSearchParams] = useSearchParams();
    useEffect(() => {
        if (searchParams.get('tab') === 'notifications') setActiveTab('notifications');
    }, [searchParams]);
    const requestedPlayArenaAction = searchParams.get('playArenaAction');
    const playArenaAction = ['add', 'edit', 'delete'].includes(requestedPlayArenaAction)
        ? requestedPlayArenaAction
        : '';
    const [studentEnrollmentOverview, setStudentEnrollmentOverview] = useState(null);
    const [isLoadingEnrollmentOverview, setIsLoadingEnrollmentOverview] = useState(true);
    const [enrollmentOverviewError, setEnrollmentOverviewError] = useState('');
    const [students, setStudents] = useState([]);
    const [isLoadingStudents, setIsLoadingStudents] = useState(true);
    const [studentsError, setStudentsError] = useState('');
    const [tuitionRequests, setTuitionRequests] = useState([]);
    const [isLoadingTuitionRequests, setIsLoadingTuitionRequests] = useState(true);
    const [tuitionRequestsError, setTuitionRequestsError] = useState('');
    const [tuitionRequestsNotice, setTuitionRequestsNotice] = useState('');
    const [reviewingTuitionRequestId, setReviewingTuitionRequestId] = useState('');
    const [editingStudentId, setEditingStudentId] = useState('');
    const [feeForm, setFeeForm] = useState({ totalFee: '', paidAmount: '0' });
    const [isSavingFee, setIsSavingFee] = useState(false);
    const [feeNotice, setFeeNotice] = useState('');
    const [pendingPayments, setPendingPayments] = useState([]);
    const [isLoadingPayments, setIsLoadingPayments] = useState(true);
    const [paymentsError, setPaymentsError] = useState('');
    const [paymentsNotice, setPaymentsNotice] = useState('');
    const [reviewingPaymentId, setReviewingPaymentId] = useState('');
    const [pendingCashPayments, setPendingCashPayments] = useState([]);
    const [isLoadingCashPayments, setIsLoadingCashPayments] = useState(true);
    const [cashPaymentsError, setCashPaymentsError] = useState('');
    const [cashPaymentsNotice, setCashPaymentsNotice] = useState('');
    const [reviewingCashPaymentId, setReviewingCashPaymentId] = useState('');
    const [cashPaymentAmounts, setCashPaymentAmounts] = useState({});
    const [pendingCoursePayments, setPendingCoursePayments] = useState([]);
    const [isLoadingCoursePayments, setIsLoadingCoursePayments] = useState(true);
    const [coursePaymentsError, setCoursePaymentsError] = useState('');
    const [coursePaymentsNotice, setCoursePaymentsNotice] = useState('');
    const [reviewingCoursePaymentId, setReviewingCoursePaymentId] = useState('');
    const [coursePaymentAmounts, setCoursePaymentAmounts] = useState({});
    const [confirmedCourseCashPayments, setConfirmedCourseCashPayments] = useState([]);
    const [isLoadingConfirmedCourseCashPayments, setIsLoadingConfirmedCourseCashPayments] = useState(true);
    const [confirmedCourseCashPaymentsError, setConfirmedCourseCashPaymentsError] = useState('');
    const confirmedTuitionCashPayments = students.flatMap((student) => (
        student.payments
            .filter((payment) => payment.paymentMethod === 'cash' && payment.status === 'verified')
            .map((payment) => ({ student, payment }))
    ));

    const loadStudentEnrollmentOverview = useCallback(async () => {
        setEnrollmentOverviewError('');
        setIsLoadingEnrollmentOverview(true);
        try {
            setStudentEnrollmentOverview(await apiRequest('/enrollments/admin'));
        } catch (error) {
            setEnrollmentOverviewError(error instanceof Error ? error.message : 'Could not load the student enrollment list.');
        } finally {
            setIsLoadingEnrollmentOverview(false);
        }
    }, []);

    const loadStudentFees = useCallback(async () => {
        setStudentsError('');
        try {
            setStudents(await apiRequest('/students/fees'));
        } catch (error) {
            setStudentsError(error instanceof Error ? error.message : 'Could not load student fee details.');
        } finally {
            setIsLoadingStudents(false);
        }
    }, []);

    const loadTuitionRequests = useCallback(async () => {
        setTuitionRequestsError('');
        try {
            setTuitionRequests(await apiRequest('/students/tuition-requests'));
        } catch (error) {
            setTuitionRequestsError(error instanceof Error ? error.message : 'Could not load tuition requests.');
        } finally {
            setIsLoadingTuitionRequests(false);
        }
    }, []);

    const loadPendingPayments = useCallback(async () => {
        setPaymentsError('');
        try {
            setPendingPayments(await apiRequest('/students/fees/payments/pending'));
        } catch (error) {
            setPaymentsError(error instanceof Error ? error.message : 'Could not load pending payments.');
        } finally {
            setIsLoadingPayments(false);
        }
    }, []);

    const loadPendingCashPayments = useCallback(async () => {
        setCashPaymentsError('');
        try {
            setPendingCashPayments(await apiRequest('/students/fees/cash-payments/pending'));
        } catch (error) {
            setCashPaymentsError(error instanceof Error ? error.message : 'Could not load pending cash payments.');
        } finally {
            setIsLoadingCashPayments(false);
        }
    }, []);

    const loadPendingCoursePayments = useCallback(async () => {
        setCoursePaymentsError('');
        try {
            setPendingCoursePayments(await apiRequest('/enrollments/payments/pending'));
        } catch (error) {
            setCoursePaymentsError(error instanceof Error ? error.message : 'Could not load pending course payments.');
        } finally {
            setIsLoadingCoursePayments(false);
        }
    }, []);

    const loadConfirmedCourseCashPayments = useCallback(async () => {
        setConfirmedCourseCashPaymentsError('');
        try {
            setConfirmedCourseCashPayments(await apiRequest('/enrollments/payments/cash-confirmed'));
        } catch (error) {
            setConfirmedCourseCashPaymentsError(error instanceof Error ? error.message : 'Could not load confirmed cash installments.');
        } finally {
            setIsLoadingConfirmedCourseCashPayments(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/fees')
            .then((result) => {
                if (isMounted) setStudents(result);
            })
            .catch((error) => {
                if (isMounted) setStudentsError(error instanceof Error ? error.message : 'Could not load student fee details.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingStudents(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/enrollments/admin')
            .then((result) => {
                if (isMounted) setStudentEnrollmentOverview(result);
            })
            .catch((error) => {
                if (isMounted) setEnrollmentOverviewError(error instanceof Error ? error.message : 'Could not load the student enrollment list.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingEnrollmentOverview(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/tuition-requests')
            .then((result) => {
                if (isMounted) setTuitionRequests(result);
            })
            .catch((error) => {
                if (isMounted) setTuitionRequestsError(error instanceof Error ? error.message : 'Could not load tuition requests.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingTuitionRequests(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/fees/payments/pending')
            .then((result) => {
                if (isMounted) setPendingPayments(result);
            })
            .catch((error) => {
                if (isMounted) setPaymentsError(error instanceof Error ? error.message : 'Could not load pending payments.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingPayments(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/fees/cash-payments/pending')
            .then((result) => {
                if (isMounted) setPendingCashPayments(result);
            })
            .catch((error) => {
                if (isMounted) setCashPaymentsError(error instanceof Error ? error.message : 'Could not load pending cash payments.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingCashPayments(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/enrollments/payments/pending')
            .then((result) => {
                if (isMounted) setPendingCoursePayments(result);
            })
            .catch((error) => {
                if (isMounted) setCoursePaymentsError(error instanceof Error ? error.message : 'Could not load pending course payments.');
            })
            .finally(() => {
                if (isMounted) setIsLoadingCoursePayments(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        apiRequest('/enrollments/payments/cash-confirmed')
            .then((result) => {
                if (isMounted) setConfirmedCourseCashPayments(result);
            })
            .catch((error) => {
                if (isMounted) {
                    setConfirmedCourseCashPaymentsError(error instanceof Error ? error.message : 'Could not load confirmed cash installments.');
                }
            })
            .finally(() => {
                if (isMounted) setIsLoadingConfirmedCourseCashPayments(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    async function reviewPayment(paymentId, action) {
        setPaymentsError('');
        setPaymentsNotice('');
        setReviewingPaymentId(paymentId);
        try {
            const result = await apiRequest(`/students/fees/payments/${paymentId}`, {
                method: 'PATCH',
                body: JSON.stringify({ action })
            });
            setPaymentsNotice(result.message);
            await Promise.all([loadPendingPayments(), action === 'approve' ? loadStudentFees() : Promise.resolve()]);
        } catch (error) {
            setPaymentsError(error instanceof Error ? error.message : 'Could not review the payment.');
        } finally {
            setReviewingPaymentId('');
        }
    }

    async function reviewCashPayment(paymentId, action, amount) {
        setCashPaymentsError('');
        setCashPaymentsNotice('');
        setReviewingCashPaymentId(paymentId);
        try {
            const result = await apiRequest(`/students/fees/payments/${paymentId}`, {
                method: 'PATCH',
                body: JSON.stringify({ action, ...(amount === undefined ? {} : { amount }) })
            });
            setCashPaymentsNotice(result.message);
            await Promise.all([loadPendingCashPayments(), loadStudentFees()]);
        } catch (error) {
            setCashPaymentsError(error instanceof Error ? error.message : 'Could not review the cash payment.');
        } finally {
            setReviewingCashPaymentId('');
        }
    }

    async function reviewCoursePayment(paymentId, action, amount) {
        setCoursePaymentsError('');
        setCoursePaymentsNotice('');
        setReviewingCoursePaymentId(paymentId);
        try {
            const result = await apiRequest(`/enrollments/payments/${paymentId}`, {
                method: 'PATCH',
                body: JSON.stringify({ action, ...(amount === undefined ? {} : { amount }) })
            });
            setCoursePaymentsNotice(result.message);
            await Promise.all([
                loadPendingCoursePayments(),
                action === 'approve' ? loadConfirmedCourseCashPayments() : Promise.resolve(),
                action === 'approve' ? loadStudentEnrollmentOverview() : Promise.resolve(),
                action === 'approve' ? loadStudentFees() : Promise.resolve()
            ]);
        } catch (error) {
            setCoursePaymentsError(error instanceof Error ? error.message : 'Could not review the course payment.');
        } finally {
            setReviewingCoursePaymentId('');
        }
    }

    async function reviewTuitionRequest(studentId, action) {
        setTuitionRequestsError('');
        setTuitionRequestsNotice('');
        setReviewingTuitionRequestId(studentId);
        try {
            const result = await apiRequest(`/students/tuition-requests/${studentId}`, {
                method: 'PATCH',
                body: JSON.stringify({ action })
            });
            setTuitionRequestsNotice(result.message);
            await Promise.all([
                loadTuitionRequests(),
                action === 'approve' ? loadStudentFees() : Promise.resolve()
            ]);
        } catch (error) {
            setTuitionRequestsError(error instanceof Error ? error.message : 'Could not review the tuition request.');
        } finally {
            setReviewingTuitionRequestId('');
        }
    }

    function startFeeEdit(student) {
        setEditingStudentId(student.id);
        setFeeForm({
            totalFee: student.totalFee == null ? '' : String(student.totalFee),
            paidAmount: student.paidAmount == null ? '0' : String(student.paidAmount)
        });
        setStudentsError('');
        setFeeNotice('');
    }

    async function saveStudentFee(event, studentId) {
        event.preventDefault();
        setStudentsError('');
        setFeeNotice('');
        setIsSavingFee(true);
        try {
            const updatedStudent = await apiRequest(`/students/fees/${studentId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    totalFee: feeForm.totalFee,
                    paidAmount: feeForm.paidAmount
                })
            });
            setStudents((current) => current.map((student) => student.id === studentId ? updatedStudent : student));
            setEditingStudentId('');
            setFeeNotice(`Fee details saved for ${updatedStudent.username}.`);
        } catch (error) {
            setStudentsError(error instanceof Error ? error.message : 'Could not save student fee details.');
        } finally {
            setIsSavingFee(false);
        }
    }

    const managementActions = [
        {
            label: 'Add',
            icon: <AddCircle />,
            targets: [
                { label: 'Teacher', to: '/admin/teachers?action=add' },
                { label: 'Course', to: '/allcourses?action=add' },
                { label: 'Batch', to: '/allbatches?action=add' },
                { label: 'Note', to: '/notes?action=add' },
                { label: 'Play Arena quiz', to: '/admin?playArenaAction=add' }
            ]
        },
        {
            label: 'Edit',
            icon: <Edit />,
            targets: [
                { label: 'Teacher', to: '/admin/teachers#teachers' },
                { label: 'Course', to: '/allcourses#courses' },
                { label: 'Batch', to: '/allbatches#batches' },
                { label: 'Note', to: '/notes#study-notes' },
                { label: 'Play Arena quiz', to: '/admin?playArenaAction=edit' }
            ]
        },
        {
            label: 'Delete',
            icon: <Delete />,
            targets: [
                { label: 'Teacher', to: '/admin/teachers#teachers' },
                { label: 'Course', to: '/allcourses#courses' },
                { label: 'Batch', to: '/allbatches#batches' },
                { label: 'Note', to: '/notes#study-notes' },
                { label: 'Play Arena quiz', to: '/admin?playArenaAction=delete' }
            ]
        }
    ];

    const [pinForm, setPinForm] = useState({ currentPin: '', newPin: '', confirmPin: '' });
    const [pinMessage, setPinMessage] = useState('');
    const [pinError, setPinError] = useState('');
    const [isChangingPin, setIsChangingPin] = useState(false);
    const [showPinForm, setShowPinForm] = useState(false);
    const [visiblePins, setVisiblePins] = useState({ currentPin: false, newPin: false, confirmPin: false });

    function togglePinVisibility(field) {
        setVisiblePins((current) => ({ ...current, [field]: !current[field] }));
    }

    async function handlePinChange(event) {
        event.preventDefault();
        setPinMessage('');
        setPinError('');

        if (pinForm.newPin !== pinForm.confirmPin) {
            setPinError('The new PINs do not match.');
            return;
        }
        if (!/^\d{8,}$/.test(pinForm.newPin)) {
            setPinError('The new PIN must contain at least 8 digits.');
            return;
        }

        setIsChangingPin(true);
        try {
            const result = await apiRequest('/login/change-pin', {
                method: 'POST',
                body: JSON.stringify({
                    currentPin: pinForm.currentPin,
                    newPin: pinForm.newPin
                })
            });
            setPinForm({ currentPin: '', newPin: '', confirmPin: '' });
            setPinMessage(result.message || 'Admin PIN changed successfully.');
        } catch (err) {
            setPinError(err instanceof Error ? err.message : 'Could not change the admin PIN.');
        } finally {
            setIsChangingPin(false);
        }
    }



    
    return(
        <>
            
            <div className="admin-page">
                <section className="admin-toolbar-section">
                    <nav className="admin-toolbar" aria-label="Admin actions">
                        {managementActions.map((action) => (
                            <details className="admin-action-menu" key={action.label}>
                                <summary aria-label={`${action.label} management items`}>
                                    {action.icon}<span>{action.label}</span><ArrowDropDown className="admin-action-chevron" />
                                </summary>
                                <div className="admin-action-options">
                                    {action.targets.map((target) => (
                                        <Link key={target.label} to={target.to}>{target.label}</Link>
                                    ))}
                                </div>
                            </details>
                        ))}
                        <div className="admin-action-group" aria-label="Enquiry actions">
                            <span className="admin-action-label">Enquiries</span>
                            <Link className="admin-action-button" to="#enquiries" aria-label="Open enquiry inbox" title="Open enquiry inbox"><Groups /></Link>
                        </div>
                        <div className="admin-action-group" aria-label="Teacher application actions">
                            <span className="admin-action-label">Teacher applications</span>
                            <Link className="admin-action-button" to="/admin/teachers#applications" aria-label="Review teacher applications" title="Review teacher applications"><School /></Link>
                        </div>
                        <ThemeToggle />
                    </nav>
                </section>
            <header>
                <div className="dashboard-welcome">
                    <span className="dashboard-kicker"><SpaceDashboard /> ADMIN WORKSPACE</span>
                    <h1>Welcome to the admin panel</h1>
                    <p>Here’s a quick look at your learning community.</p>
                </div>
                
                <div className="dashboard-header-icon"><Groups/> </div>
            </header>

            <nav className="dashboard-tabs" aria-label="Admin dashboard sections">
                <button type="button" aria-pressed={activeTab === 'dashboard' && !playArenaAction} onClick={() => {
                    setActiveTab('dashboard');
                    if (playArenaAction) setSearchParams({});
                }}>Dashboard</button>
                <button type="button" aria-pressed={activeTab === 'notifications' && !playArenaAction} onClick={() => {
                    setActiveTab('notifications');
                    if (playArenaAction) setSearchParams({});
                }}>Notifications</button>
            </nav>

            {playArenaAction ? <PlayArenaManagement key={playArenaAction} action={playArenaAction} /> : activeTab === 'notifications' ? <Notifications role="admin" /> : <main>
                <Enquiries />
                <section className="admin-student-fees">
                    <div className="admin-fees-heading">
                        <h2><span className="section-icon icon-coral"><Groups /></span>Student enrollment list</h2>
                        <button className="admin-fees-refresh" type="button" onClick={loadStudentEnrollmentOverview} disabled={isLoadingEnrollmentOverview}>Refresh</button>
                    </div>
                    <p className="admin-fees-description">
                        {studentEnrollmentOverview
                            ? `${studentEnrollmentOverview.totalStudents} registered students, ordered by registration date.`
                            : 'Loading the registered student count…'}
                    </p>
                    {enrollmentOverviewError && <p className="admin-fees-error" role="alert">{enrollmentOverviewError}</p>}
                    <div className="admin-fees-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">No.</th>
                                    <th scope="col">Student</th>
                                    <th scope="col">Email</th>
                                    <th scope="col">Courses enrolled</th>
                                    <th scope="col">Batches enrolled</th>
                                </tr>
                            </thead>
                            <tbody>
                                {isLoadingEnrollmentOverview ? (
                                    <tr><td colSpan="5">Loading students and enrollments…</td></tr>
                                ) : studentEnrollmentOverview?.students.length ? (
                                    studentEnrollmentOverview.students.map((student) => (
                                        <tr key={student.id}>
                                            <td>{student.sequence}</td>
                                            <td>{student.username}</td>
                                            <td>{student.email}</td>
                                            <td>{student.courses.length ? student.courses.join(', ') : 'None'}</td>
                                            <td>{student.batches.length ? student.batches.join(', ') : 'None'}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr><td colSpan="5">No students are registered yet.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
                <section className="admin-student-fees">
                <div className="admin-fees-heading">
                    <h2><span className="section-icon icon-coral"><AccountBalanceWallet /></span>Students fees</h2>
                    <button className="admin-fees-refresh" type="button" onClick={loadStudentFees} disabled={isLoadingStudents}>Refresh</button>
                </div>
                <p className="admin-fees-description">Students with recorded fees or course enrollments. Payment references and their review status appear alongside each fee balance.</p>
                {studentsError && <p className="admin-fees-error" role="alert">{studentsError}</p>}
                {feeNotice && <p className="admin-fees-notice" role="status">{feeNotice}</p>}
                <div className="admin-fees-table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Name</th>
                                <th scope="col">Email</th>
                                <th scope="col">Total fee</th>
                                <th scope="col">Paid</th>
                                <th scope="col">Balance</th>
                                <th scope="col">Payment history</th>
                                <th scope="col">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoadingStudents ? (
                                <tr><td colSpan="7">Loading student fee details…</td></tr>
                            ) : students.length === 0 ? (
                                <tr><td colSpan="7">No students with fee records or course enrollments yet.</td></tr>
                            ) : students.map((student) => (
                                <tr key={student.id}>
                                    <td>{student.username}</td>
                                    <td>{student.email}</td>
                                    {editingStudentId === student.id ? (
                                        <td colSpan="4">
                                            <form className="admin-fee-edit-form" onSubmit={(event) => saveStudentFee(event, student.id)}>
                                                <label>Total fee
                                                    <input type="number" min="0" step="0.01" value={feeForm.totalFee} onChange={(event) => setFeeForm((current) => ({ ...current, totalFee: event.target.value }))} required />
                                                </label>
                                                <label>Paid
                                                    <input type="number" min="0" step="0.01" value={feeForm.paidAmount} onChange={(event) => setFeeForm((current) => ({ ...current, paidAmount: event.target.value }))} required />
                                                </label>
                                                <div className="admin-fee-edit-actions">
                                                    <button type="submit" disabled={isSavingFee}>{isSavingFee ? 'Saving…' : 'Save'}</button>
                                                    <button type="button" onClick={() => setEditingStudentId('')} disabled={isSavingFee}>Cancel</button>
                                                </div>
                                            </form>
                                        </td>
                                    ) : (
                                        <>
                                            <td>{student.totalFee == null ? 'Not set' : `₹${Number(student.totalFee).toLocaleString('en-IN')}`}</td>
                                            <td>{student.paidAmount == null ? 'Not set' : `₹${Number(student.paidAmount).toLocaleString('en-IN')}`}</td>
                                            <td>{student.remaining == null ? 'Not set' : student.remaining > 0 ? `₹${Number(student.remaining).toLocaleString('en-IN')}` : 'Paid in full'}</td>
                                            <td>
                                                {student.payments.length ? (
                                                    <ul className="admin-fee-payment-history">
                                                        {student.payments.map((payment) => (
                                                            <li key={payment.id}>
                                                                <span>₹{Number(payment.amount).toLocaleString('en-IN')} · {payment.paymentMethod === 'cash' ? 'Cash' : `UPI · ${payment.utr}`}</span>
                                                                <strong className={`payment-status payment-status-${payment.status}`}>{payment.status}</strong>
                                                                <small>{new Date(payment.submittedAt).toLocaleString()}</small>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                ) : <span>No payment references</span>}
                                            </td>
                                            <td><button className="admin-fee-edit-button" type="button" onClick={() => startFeeEdit(student)}><Edit /> {student.totalFee == null ? 'Set fees' : 'Edit fees'}</button></td>
                                        </>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                </section>
                <section className="admin-student-fees admin-tuition-requests">
                    <div className="admin-fees-heading">
                        <h2><span className="section-icon icon-coral"><AccountBalanceWallet /></span>Student tuition requests</h2>
                        <button className="admin-fees-refresh" type="button" onClick={loadTuitionRequests} disabled={isLoadingTuitionRequests}>Refresh</button>
                    </div>
                    <p className="admin-fees-description">Review the class and courses each student selected during registration. Approving a request does not enroll the student or confirm payment.</p>
                    {tuitionRequestsError && <p className="admin-fees-error" role="alert">{tuitionRequestsError}</p>}
                    {tuitionRequestsNotice && <p className="admin-fees-notice" role="status">{tuitionRequestsNotice}</p>}
                    <div className="admin-fees-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Student</th>
                                    <th scope="col">Email</th>
                                    <th scope="col">Class</th>
                                    <th scope="col">Requested courses</th>
                                    <th scope="col">Status</th>
                                    <th scope="col">Requested</th>
                                    <th scope="col">Review</th>
                                </tr>
                            </thead>
                            <tbody>
                                {isLoadingTuitionRequests ? (
                                    <tr><td colSpan="7">Loading tuition requests…</td></tr>
                                ) : tuitionRequests.length === 0 ? (
                                    <tr><td colSpan="7">No tuition requests have been submitted.</td></tr>
                                ) : tuitionRequests.map((request) => (
                                    <tr key={request.id}>
                                        <td>{request.username}</td>
                                        <td>{request.email}</td>
                                        <td>{request.tuitionClass}</td>
                                        <td>{request.courses.map((course) => course.course_name).join(', ') || 'No available courses'}</td>
                                        <td><strong className={`payment-status payment-status-${request.status}`}>{request.status}</strong></td>
                                        <td>{new Date(request.createdAt).toLocaleString()}</td>
                                        <td>
                                            {request.status === 'pending' ? (
                                                <div className="admin-payment-review-actions">
                                                    <button type="button" onClick={() => reviewTuitionRequest(request.id, 'approve')} disabled={Boolean(reviewingTuitionRequestId)}>{reviewingTuitionRequestId === request.id ? 'Saving…' : 'Approve'}</button>
                                                    <button type="button" onClick={() => reviewTuitionRequest(request.id, 'reject')} disabled={Boolean(reviewingTuitionRequestId)}>Reject</button>
                                                </div>
                                            ) : request.reviewedAt ? new Date(request.reviewedAt).toLocaleString() : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
                <section className="admin-student-fees admin-pending-payments">
                    <div className="admin-fees-heading">
                        <h2><span className="section-icon icon-coral"><AccountBalanceWallet /></span>Student tuition fees</h2>
                        <button className="admin-fees-refresh" type="button" onClick={loadPendingPayments} disabled={isLoadingPayments}>Refresh</button>
                    </div>
                    <p className="admin-fees-description">Verify each UTR against your UPI account before approving. Student balances are updated only when you approve a reference.</p>
                    {paymentsError && <p className="admin-fees-error" role="alert">{paymentsError}</p>}
                    {paymentsNotice && <p className="admin-fees-notice" role="status">{paymentsNotice}</p>}
                    <div className="admin-fees-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Student</th>
                                    <th scope="col">Email</th>
                                    <th scope="col">Amount</th>
                                    <th scope="col">UTR</th>
                                    <th scope="col">Submitted</th>
                                    <th scope="col">Review</th>
                                </tr>
                            </thead>
                            <tbody>
                                {isLoadingPayments ? (
                                    <tr><td colSpan="6">Loading payment references…</td></tr>
                                ) : pendingPayments.length === 0 ? (
                                    <tr><td colSpan="6">No payment references are waiting for review.</td></tr>
                                ) : pendingPayments.map((payment) => (
                                    <tr key={payment.id}>
                                        <td>{payment.username}</td>
                                        <td>{payment.email}</td>
                                        <td>₹{Number(payment.amount).toLocaleString('en-IN')}</td>
                                        <td>{payment.utr}</td>
                                        <td>{new Date(payment.submittedAt).toLocaleString()}</td>
                                        <td>
                                            <div className="admin-payment-review-actions">
                                                <button type="button" onClick={() => reviewPayment(payment.id, 'approve')} disabled={Boolean(reviewingPaymentId)}>{reviewingPaymentId === payment.id ? 'Saving…' : 'Approve'}</button>
                                                <button type="button" onClick={() => reviewPayment(payment.id, 'reject')} disabled={Boolean(reviewingPaymentId)}>Reject</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
                <section className="admin-student-fees admin-pending-payments">
                        <div className="admin-fees-heading">
                            <h2><span className="section-icon icon-coral"><AccountBalanceWallet /></span>Cash payments to confirm</h2>
                            <button
                                className="admin-fees-refresh"
                                type="button"
                                onClick={() => {
                                    loadPendingCashPayments();
                                    loadStudentFees();
                                }}
                                disabled={isLoadingCashPayments || isLoadingStudents}
                            >
                                Refresh
                            </button>
                        </div>
                        <p className="admin-fees-description">Confirm cash was physically received, and enter the actual amount received. Fee progress shows what is confirmed so far and the balance after this receipt.</p>
                        {cashPaymentsError && <p className="admin-fees-error" role="alert">{cashPaymentsError}</p>}
                        {cashPaymentsNotice && <p className="admin-fees-notice" role="status">{cashPaymentsNotice}</p>}
                        <div className="admin-fees-table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th scope="col">Student</th>
                                        <th scope="col">Email</th>
                                        <th scope="col">Fee progress</th>
                                        <th scope="col">Amount received (₹)</th>
                                        <th scope="col">Submitted</th>
                                        <th scope="col">Review</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoadingCashPayments ? (
                                        <tr><td colSpan="6">Loading cash payments…</td></tr>
                                    ) : pendingCashPayments.length === 0 ? (
                                        <tr><td colSpan="6">No cash payments are waiting for confirmation.</td></tr>
                                    ) : pendingCashPayments.map((payment) => {
                                        const amount = Number(cashPaymentAmounts[payment.id] ?? payment.amount);
                                        const maxAmount = Number(payment.maxAmount ?? payment.amount);
                                        const canConfirm = Number.isFinite(amount) && amount > 0 && amount <= maxAmount;
                                        const remainingAfterReceipt = Math.max(0, Number(payment.remainingAmount ?? 0) - amount);
                                        return (
                                            <tr key={payment.id}>
                                                <td>{payment.username}</td>
                                                <td>{payment.email}</td>
                                                <td>
                                                    <div className="admin-payment-progress">
                                                        <span>Total fee: ₹{Number(payment.totalFee ?? 0).toLocaleString('en-IN')}</span>
                                                        <span>Confirmed so far: ₹{Number(payment.paidAmount ?? 0).toLocaleString('en-IN')}</span>
                                                        <strong>Remaining after receipt: ₹{remainingAfterReceipt.toLocaleString('en-IN')}</strong>
                                                    </div>
                                                </td>
                                                <td>
                                                    <input
                                                        className="admin-cash-payment-amount"
                                                        type="number"
                                                        min="0.01"
                                                        max={maxAmount}
                                                        step="0.01"
                                                        value={cashPaymentAmounts[payment.id] ?? String(payment.amount)}
                                                        onChange={(event) => setCashPaymentAmounts((current) => ({ ...current, [payment.id]: event.target.value }))}
                                                        aria-label={`Actual cash received from ${payment.username}`}
                                                    />
                                                </td>
                                                <td>{new Date(payment.submittedAt).toLocaleString()}</td>
                                                <td>
                                                    <div className="admin-payment-review-actions">
                                                        <button type="button" onClick={() => reviewCashPayment(payment.id, 'approve', amount)} disabled={Boolean(reviewingCashPaymentId) || !canConfirm}>{reviewingCashPaymentId === payment.id ? 'Saving…' : 'Confirm received'}</button>
                                                        <button type="button" onClick={() => reviewCashPayment(payment.id, 'reject')} disabled={Boolean(reviewingCashPaymentId)}>Reject</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className="admin-confirmed-cash-history">
                            <h3>Confirmed tuition cash payments</h3>
                            <p className="admin-fees-description">Approved cash installments stay listed here with the student’s updated paid total and remaining fee balance.</p>
                            {studentsError && <p className="admin-fees-error" role="alert">{studentsError}</p>}
                            <div className="admin-fees-table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th scope="col">Student</th>
                                            <th scope="col">Email</th>
                                            <th scope="col">This installment</th>
                                            <th scope="col">Total fee</th>
                                            <th scope="col">Total paid</th>
                                            <th scope="col">Remaining</th>
                                            <th scope="col">Confirmed</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {isLoadingStudents ? (
                                            <tr><td colSpan="7">Loading confirmed cash payments…</td></tr>
                                        ) : confirmedTuitionCashPayments.length === 0 ? (
                                            <tr><td colSpan="7">No tuition cash installments have been confirmed yet.</td></tr>
                                        ) : confirmedTuitionCashPayments.map(({ student, payment }) => (
                                            <tr key={payment.id}>
                                                <td>{student.username}</td>
                                                <td>{student.email}</td>
                                                <td>₹{Number(payment.amount).toLocaleString('en-IN')}</td>
                                                <td>₹{Number(student.totalFee).toLocaleString('en-IN')}</td>
                                                <td>₹{Number(student.paidAmount).toLocaleString('en-IN')}</td>
                                                <td>{student.remaining > 0 ? `₹${Number(student.remaining).toLocaleString('en-IN')}` : 'Paid in full'}</td>
                                                <td>{new Date(payment.reviewedAt || payment.submittedAt).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                </section>
                <section className="admin-student-fees admin-pending-payments">
                    <div className="admin-fees-heading">
                        <h2><span className="section-icon icon-coral"><AccountBalanceWallet /></span>Course and batch payments awaiting verification</h2>
                        <button
                            className="admin-fees-refresh"
                            type="button"
                            onClick={() => {
                                loadPendingCoursePayments();
                                loadConfirmedCourseCashPayments();
                            }}
                            disabled={isLoadingCoursePayments || isLoadingConfirmedCourseCashPayments}
                        >
                            Refresh
                        </button>
                    </div>
                    <p className="admin-fees-description">Verify each UPI reference or confirm cash was received before approving. Fee progress shows the confirmed amount and remaining balance; enrollment starts only after the full fee is paid.</p>
                    {coursePaymentsError && <p className="admin-fees-error" role="alert">{coursePaymentsError}</p>}
                    {coursePaymentsNotice && <p className="admin-fees-notice" role="status">{coursePaymentsNotice}</p>}
                    <div className="admin-fees-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Student</th>
                                    <th scope="col">Email</th>
                                    <th scope="col">Item</th>
                                    <th scope="col">Fee progress</th>
                                    <th scope="col">Payment amount / actual cash (₹)</th>
                                    <th scope="col">Payment method / reference</th>
                                    <th scope="col">Submitted</th>
                                    <th scope="col">Review</th>
                                </tr>
                            </thead>
                            <tbody>
                                {isLoadingCoursePayments ? (
                                    <tr><td colSpan="8">Loading course payment references…</td></tr>
                                ) : pendingCoursePayments.length === 0 ? (
                                    <tr><td colSpan="8">No course payments are waiting for review.</td></tr>
                                ) : pendingCoursePayments.map((payment) => {
                                    const amount = Number(coursePaymentAmounts[payment.id] ?? payment.amount);
                                    const maxAmount = Number(payment.remainingAmount ?? payment.amount);
                                    const balanceBeforePayment = Number(payment.balanceBeforePayment ?? 0);
                                    const remainingAfterPayment = Math.max(0, balanceBeforePayment - amount);
                                    const canConfirmAmount = payment.paymentMethod !== 'cash'
                                        || (Number.isFinite(amount) && amount > 0 && amount <= maxAmount);
                                    return (
                                        <tr key={payment.id}>
                                            <td>{payment.username}</td>
                                            <td>{payment.email}</td>
                                            <td>{payment.itemType === 'batch' ? 'Batch' : 'Course'}: {payment.itemName}</td>
                                            <td>
                                                <div className="admin-payment-progress">
                                                    <span>Total fee: ₹{Number(payment.totalAmount ?? payment.amount).toLocaleString('en-IN')}</span>
                                                    <span>Confirmed so far: ₹{Number(payment.paidAmount ?? 0).toLocaleString('en-IN')}</span>
                                                    <strong>Remaining after payment: ₹{remainingAfterPayment.toLocaleString('en-IN')}</strong>
                                                </div>
                                            </td>
                                            <td>
                                                {payment.paymentMethod === 'cash' ? (
                                                    <input
                                                        className="admin-cash-payment-amount"
                                                        type="number"
                                                        min="0.01"
                                                        max={maxAmount}
                                                        step="0.01"
                                                        value={coursePaymentAmounts[payment.id] ?? String(payment.amount)}
                                                        onChange={(event) => setCoursePaymentAmounts((current) => ({ ...current, [payment.id]: event.target.value }))}
                                                        aria-label={`Actual cash received from ${payment.username}`}
                                                    />
                                                ) : `₹${Number(payment.amount).toLocaleString('en-IN')}`}
                                            </td>
                                            <td>{payment.paymentMethod === 'cash' ? 'Cash' : `UPI · ${payment.utr}`}</td>
                                            <td>{new Date(payment.submittedAt).toLocaleString()}</td>
                                            <td>
                                                <div className="admin-payment-review-actions">
                                                    <button
                                                        type="button"
                                                        onClick={() => reviewCoursePayment(payment.id, 'approve', payment.paymentMethod === 'cash' ? amount : undefined)}
                                                        disabled={Boolean(reviewingCoursePaymentId) || !canConfirmAmount}
                                                    >
                                                        {reviewingCoursePaymentId === payment.id
                                                            ? 'Saving…'
                                                            : payment.paymentMethod === 'cash' ? 'Confirm cash received' : 'Approve'}
                                                    </button>
                                                    <button type="button" onClick={() => reviewCoursePayment(payment.id, 'reject')} disabled={Boolean(reviewingCoursePaymentId)}>Reject</button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="admin-confirmed-cash-history">
                        <h3>Confirmed cash installments</h3>
                        <p className="admin-fees-description">Confirmed installments remain listed here with the student’s total paid and outstanding balance.</p>
                        {confirmedCourseCashPaymentsError && <p className="admin-fees-error" role="alert">{confirmedCourseCashPaymentsError}</p>}
                        <div className="admin-fees-table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th scope="col">Student</th>
                                        <th scope="col">Email</th>
                                        <th scope="col">Item</th>
                                        <th scope="col">This installment</th>
                                        <th scope="col">Total fee</th>
                                        <th scope="col">Total confirmed</th>
                                        <th scope="col">Remaining</th>
                                        <th scope="col">Confirmed</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {isLoadingConfirmedCourseCashPayments ? (
                                        <tr><td colSpan="8">Loading confirmed cash installments…</td></tr>
                                    ) : confirmedCourseCashPayments.length === 0 ? (
                                        <tr><td colSpan="8">No course or batch cash installments have been confirmed yet.</td></tr>
                                    ) : confirmedCourseCashPayments.map((payment) => (
                                        <tr key={payment.id}>
                                            <td>{payment.username}</td>
                                            <td>{payment.email}</td>
                                            <td>{payment.itemType === 'batch' ? 'Batch' : 'Course'}: {payment.itemName}</td>
                                            <td>₹{Number(payment.installmentAmount).toLocaleString('en-IN')}</td>
                                            <td>₹{Number(payment.totalAmount).toLocaleString('en-IN')}</td>
                                            <td>₹{Number(payment.totalPaid).toLocaleString('en-IN')}</td>
                                            <td>{payment.remainingAmount > 0 ? `₹${Number(payment.remainingAmount).toLocaleString('en-IN')}` : 'Paid in full'}</td>
                                            <td>{new Date(payment.reviewedAt).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                <section>
                    <h2><span className="section-icon icon-blue"><Groups /></span>Teachers salary</h2>
                    <Teacher_sal/>
                </section>            
                <section className="admin-pin-settings">
                    <h2><span className="section-icon icon-purple"><AccountBalanceWallet /></span>Change admin PIN</h2>
                    <button className="admin-pin-toggle-button" type="button" aria-expanded={showPinForm} onClick={() => setShowPinForm((visible) => !visible)}>
                        {showPinForm ? 'Cancel PIN change' : 'Change PIN'}
                    </button>
                    {showPinForm && (
                    <form onSubmit={handlePinChange}>
                        <label>
                            Current admin PIN
                            <span className="admin-pin-help">Use the PIN you use to sign in as admin, not the registration code.</span>
                            <span className="admin-pin-input-wrap">
                                <input type={visiblePins.currentPin ? 'text' : 'password'} inputMode="numeric" autoComplete="current-password" value={pinForm.currentPin} onChange={(event) => setPinForm((current) => ({ ...current, currentPin: event.target.value }))} required />
                                <button className="admin-pin-visibility-toggle" type="button" aria-label={visiblePins.currentPin ? 'Hide current PIN' : 'Show current PIN'} aria-pressed={visiblePins.currentPin} onClick={() => togglePinVisibility('currentPin')}>
                                    {visiblePins.currentPin ? <VisibilityOff /> : <Visibility />}
                                </button>
                            </span>
                        </label>
                        <label>
                            New PIN (at least 8 digits)
                            <span className="admin-pin-input-wrap">
                                <input type={visiblePins.newPin ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" pattern="[0-9]{8,}" value={pinForm.newPin} onChange={(event) => setPinForm((current) => ({ ...current, newPin: event.target.value }))} required />
                                <button className="admin-pin-visibility-toggle" type="button" aria-label={visiblePins.newPin ? 'Hide new PIN' : 'Show new PIN'} aria-pressed={visiblePins.newPin} onClick={() => togglePinVisibility('newPin')}>
                                    {visiblePins.newPin ? <VisibilityOff /> : <Visibility />}
                                </button>
                            </span>
                        </label>
                        <label>
                            Confirm new PIN
                            <span className="admin-pin-input-wrap">
                                <input type={visiblePins.confirmPin ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" pattern="[0-9]{8,}" value={pinForm.confirmPin} onChange={(event) => setPinForm((current) => ({ ...current, confirmPin: event.target.value }))} required />
                                <button className="admin-pin-visibility-toggle" type="button" aria-label={visiblePins.confirmPin ? 'Hide confirmation PIN' : 'Show confirmation PIN'} aria-pressed={visiblePins.confirmPin} onClick={() => togglePinVisibility('confirmPin')}>
                                    {visiblePins.confirmPin ? <VisibilityOff /> : <Visibility />}
                                </button>
                            </span>
                        </label>
                        <ForgotPasswordHelp label="Forgot your PIN?" credential="admin PIN" />
                        <button type="submit" disabled={isChangingPin}>
                            {isChangingPin ? 'Changing PIN…' : 'Change PIN'}
                        </button>
                    </form>
                    )}
                    {pinError && <p role="alert">{pinError}</p>}
                    {pinMessage && <p role="status">{pinMessage}</p>}
                </section>
            </main>}
        </div>
        </>
        
    )
}

export default Admin


// $env:ADMIN_LOGIN_PASSWORD = '84629173'
// $env:ADMIN_REGISTRATION_CODE = 'admin'