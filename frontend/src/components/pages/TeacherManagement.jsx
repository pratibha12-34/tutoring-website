import { useEffect, useState } from 'react';
import { AddCircle, Delete, Edit, School } from '@mui/icons-material';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, apiRequestBlob } from '../api.js';
import Teacher_sal from '../layouts/Teacher_salary';
import './TeacherManagement.css';

const EMPTY_TEACHER = { name: '', subject: '', language: '', salary: '', upiVpa: '' };

const TeacherManagement = () => {
    const [searchParams] = useSearchParams();
    const [teachers, setTeachers] = useState([]);
    const [applications, setApplications] = useState([]);
    const [applicationSalaries, setApplicationSalaries] = useState({});
    const [reviewingId, setReviewingId] = useState('');
    const [downloadingResumeId, setDownloadingResumeId] = useState('');
    const [form, setForm] = useState(EMPTY_TEACHER);
    const [editingId, setEditingId] = useState('');
    const [showForm, setShowForm] = useState(searchParams.get('action') === 'add');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    async function loadTeachers() {
        setTeachers(await apiRequest('/teachers/admin'));
    }

    async function loadApplications() {
        setApplications(await apiRequest('/teacher-applications/admin'));
    }

    useEffect(() => {
        apiRequest('/teachers/admin')
            .then(setTeachers)
            .catch((requestError) => setError(requestError.message));
        apiRequest('/teacher-applications/admin')
            .then(setApplications)
            .catch((requestError) => setError(requestError.message));
    }, []);

    function startAdd() {
        setForm(EMPTY_TEACHER);
        setEditingId('');
        setError('');
        setShowForm(true);
    }

    function startEdit(teacher) {
        setForm({
            name: teacher.name,
            subject: teacher.subject,
            language: teacher.language,
            salary: teacher.salary ?? '',
            upiVpa: teacher.upiVpa ?? ''
        });
        setEditingId(teacher._id);
        setError('');
        setShowForm(true);
    }

    async function saveTeacher(event) {
        event.preventDefault();
        setError('');
        setNotice('');
        try {
            await apiRequest(editingId ? `/teachers/${editingId}` : '/teachers', {
                method: editingId ? 'PUT' : 'POST',
                body: JSON.stringify(form)
            });
            await loadTeachers();
            setShowForm(false);
            setForm(EMPTY_TEACHER);
            setEditingId('');
            setNotice(editingId ? 'Teacher details updated.' : 'Teacher added.');
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    async function removeTeacher(teacher) {
        if (!window.confirm(`Permanently remove ${teacher.name}'s teacher profile and any linked login? This revokes dashboard access and deletes their salary history, attendance, application, and resume. This cannot be undone.`)) return;
        setError('');
        setNotice('');
        try {
            await apiRequest(`/teachers/${teacher._id}`, { method: 'DELETE' });
            await loadTeachers();
            setNotice(`${teacher.name}'s teacher account and profile were removed. Dashboard access has been revoked.`);
        } catch (requestError) {
            setError(requestError.message);
            try {
                await loadTeachers();
            } catch (loadError) {
                setError(`${requestError.message} ${loadError.message}`);
            }
        }
    }

    async function reviewApplication(event, application, action) {
        event?.preventDefault();
        if (action === 'reject' && !window.confirm(`Reject ${application.name}'s teacher application?`)) return;
        setError('');
        setNotice('');
        setReviewingId(application.id);
        try {
            await apiRequest(`/teacher-applications/admin/${application.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    action,
                    ...(action === 'accept' ? { salary: applicationSalaries[application.id] } : {})
                })
            });
            await Promise.all([loadTeachers(), loadApplications()]);
            setNotice(action === 'accept'
                ? `${application.name}'s application was accepted and the teacher profile is active.`
                : `${application.name}'s application was rejected.`);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setReviewingId('');
        }
    }

    async function downloadResume(application) {
        setError('');
        setDownloadingResumeId(application.id);
        try {
            const blob = await apiRequestBlob(`/teacher-applications/admin/${application.id}/resume`);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = application.resume.fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setDownloadingResumeId('');
        }
    }

    return (
        <main className="teacher-management-page">
            <nav className="teacher-management-nav">
                <Link to="/admin">Back to admin panel</Link>
                <button type="button" onClick={startAdd}><AddCircle /> Add teacher</button>
            </nav>
            <header className="teacher-management-header">
                <span><School /></span>
                <div>
                    <p>ADMIN MANAGEMENT</p>
                    <h1>Teachers</h1>
                    <small>Manage teacher profiles, salary amounts, and private UPI payout IDs.</small>
                </div>
            </header>
            {error && <p className="teacher-management-message error" role="alert">{error}</p>}
            {notice && <p className="teacher-management-message success" role="status">{notice}</p>}
            <section className="teacher-applications" id="applications" aria-labelledby="teacher-applications-title">
                <div className="teacher-applications-heading">
                    <div>
                        <p>RECRUITMENT</p>
                        <h2 id="teacher-applications-title">Pending applications</h2>
                    </div>
                    <span>{applications.length} awaiting review</span>
                </div>
                {applications.length === 0 ? (
                    <p className="teacher-management-empty">There are no pending teacher applications.</p>
                ) : (
                    <div className="teacher-applications-grid">
                        {applications.map((application) => (
                            <article className="teacher-application-card" key={application.id}>
                                <header>
                                    <div>
                                        <h3>{application.name}</h3>
                                        <p>{application.subject} · {application.language}</p>
                                    </div>
                                    <span>{application.source === 'account_registration' ? 'Account application' : 'Public enquiry'}</span>
                                </header>
                                <dl>
                                    {application.username && <div><dt>Username</dt><dd>{application.username}</dd></div>}
                                    <div><dt>Email</dt><dd><a href={`mailto:${application.email}`}>{application.email}</a></dd></div>
                                    <div><dt>Phone</dt><dd><a href={`tel:${application.phone}`}>{application.phone}</a></dd></div>
                                    <div><dt>Current monthly salary</dt><dd>{application.currentSalary == null ? 'Not provided' : `₹${Number(application.currentSalary).toLocaleString('en-IN')}`}</dd></div>
                                    <div><dt>Expected monthly salary</dt><dd>₹{Number(application.expectedSalary).toLocaleString('en-IN')}</dd></div>
                                    <div><dt>Submitted</dt><dd>{new Date(application.submittedAt).toLocaleDateString()}</dd></div>
                                </dl>
                                {application.message && <p className="teacher-application-message">{application.message}</p>}
                                <button
                                    className="teacher-application-resume"
                                    type="button"
                                    disabled={Boolean(downloadingResumeId)}
                                    onClick={() => downloadResume(application)}
                                >
                                    {downloadingResumeId === application.id ? 'Downloading…' : `Download resume (${application.resume.fileName})`}
                                </button>
                                <form className="teacher-application-review" onSubmit={(event) => reviewApplication(event, application, 'accept')}>
                                    <label>Agreed monthly salary (₹)
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={applicationSalaries[application.id] ?? ''}
                                            onChange={(event) => setApplicationSalaries((current) => ({ ...current, [application.id]: event.target.value }))}
                                            required
                                        />
                                    </label>
                                    <div>
                                        <button type="submit" disabled={reviewingId === application.id}>
                                            {reviewingId === application.id ? 'Saving…' : 'Accept & activate'}
                                        </button>
                                        <button type="button" className="teacher-application-reject" disabled={reviewingId === application.id} onClick={(event) => reviewApplication(event, application, 'reject')}>
                                            Reject
                                        </button>
                                    </div>
                                </form>
                            </article>
                        ))}
                    </div>
                )}
            </section>
            {showForm && (
                <form className="teacher-management-form" onSubmit={saveTeacher}>
                    <h2>{editingId ? 'Edit teacher' : 'Add teacher'}</h2>
                    <label>Teacher name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} maxLength={100} required /></label>
                    <label>Subject<input value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} maxLength={100} required /></label>
                    <label>Language<input value={form.language} onChange={(event) => setForm((current) => ({ ...current, language: event.target.value }))} maxLength={80} required /></label>
                    <label>Monthly salary (₹)<input type="number" value={form.salary} onChange={(event) => setForm((current) => ({ ...current, salary: event.target.value }))} min="0" step="0.01" required /></label>
                    <label>Teacher UPI ID (for salary payouts)<input type="text" value={form.upiVpa} onChange={(event) => setForm((current) => ({ ...current, upiVpa: event.target.value }))} maxLength={100} placeholder="name@bank" autoComplete="off" /></label>
                    <div className="teacher-management-form-actions">
                        <button type="submit">{editingId ? 'Save changes' : 'Add teacher'}</button>
                        <button type="button" onClick={() => setShowForm(false)}>Cancel</button>
                    </div>
                </form>
            )}
            <section className="teacher-management-grid" id="teachers" aria-label="Teacher list">
                {teachers.length === 0 ? <p className="teacher-management-empty">No teachers have been added yet.</p> : teachers.map((teacher) => (
                    <article className="teacher-management-card" key={teacher._id}>
                        <div><h2>{teacher.name}</h2><p>{teacher.subject} · {teacher.language} · {teacher.salary == null ? 'Salary not set' : `₹${Number(teacher.salary).toLocaleString('en-IN')}`}</p></div>
                        <div className="teacher-management-card-actions">
                            <button type="button" onClick={() => startEdit(teacher)}><Edit /> Edit</button>
                            <button type="button" onClick={() => removeTeacher(teacher)}><Delete /> Remove</button>
                        </div>
                    </article>
                ))}
            </section>
            <section className="teacher-management-salary" aria-label="Teacher salaries">
                <h2>Teacher salaries</h2>
                <Teacher_sal teachers={teachers} />
            </section>
        </main>
    );
};

export default TeacherManagement;
