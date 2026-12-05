import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { NotificationsActive, Refresh } from '@mui/icons-material';
import { apiRequest } from '../api.js';
import './Notifications.css';

const ADMIN_SOURCES = [
    { key: 'tuitionRequests', path: '/students/tuition-requests' },
    { key: 'studentPayments', path: '/students/fees/payments/pending' },
    { key: 'coursePayments', path: '/enrollments/payments/pending' },
    { key: 'notes', path: '/notes' },
    { key: 'attendance', path: '/attendance/admin' }
];

function getMessage(error) {
    return error instanceof Error ? error.message : 'Could not load notifications.';
}

function formatDate(value) {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? 'Date unavailable' : date.toLocaleString();
}

function toNotifications(role, data) {
    if (role === 'student') {
        return (data.notes || []).map((note) => ({
            id: `note-${note._id}`,
            audience: 'student',
            title: `Study material: ${note.chapter}`,
            message: `${note.courseId?.course_name || 'Your course'} · ${note.summary}`,
            date: note.updatedAt || note.createdAt,
            to: '/notes'
        }));
    }

    if (role === 'teacher') {
        return (data.attendance || []).map((record) => ({
            id: `attendance-${record._id}`,
            audience: 'teacher',
            title: 'Attendance update',
            message: `Your attendance for ${record.date} was marked ${record.status}.`,
            date: record.updatedAt || record.createdAt
        }));
    }

    const notifications = [];
    (data.tuitionRequests || [])
        .filter((request) => request.status === 'pending')
        .forEach((request) => {
            notifications.push({
                id: `tuition-${request.id}`,
                audience: 'admin',
                title: 'New tuition join request',
                message: `${request.username} requested ${request.courses.map((course) => course.course_name).join(', ') || 'tuition courses'}.`,
                date: request.createdAt
            });
        });
    (data.studentPayments || []).forEach((payment) => {
        notifications.push({
            id: `student-payment-${payment.id}`,
            audience: 'admin',
            title: 'Student fee payment awaiting review',
            message: `${payment.username} submitted a payment reference for ₹${Number(payment.amount).toLocaleString('en-IN')}.`,
            date: payment.submittedAt
        });
    });
    (data.coursePayments || []).forEach((payment) => {
        notifications.push({
            id: `course-payment-${payment.id}`,
            audience: 'admin',
            title: 'Course or batch join request',
            message: `${payment.username} submitted payment for ${payment.itemType}: ${payment.itemName}.`,
            date: payment.submittedAt
        });
    });
    (data.notes || []).forEach((note) => {
        notifications.push({
            id: `note-${note._id}`,
            audience: 'student',
            title: `Study material: ${note.chapter}`,
            message: `${note.courseId?.course_name || 'Course'} · ${note.summary}`,
            date: note.updatedAt || note.createdAt,
            to: '/notes'
        });
    });
    (data.attendance || []).forEach((record) => {
        notifications.push({
            id: `attendance-${record._id}`,
            audience: 'teacher',
            title: 'Teacher attendance update',
            message: `${record.teacherId?.username || 'A teacher'} marked attendance ${record.status} for ${record.date}.`,
            date: record.updatedAt || record.createdAt
        });
    });
    return notifications;
}

const filters = [
    { value: 'all', label: 'All' },
    { value: 'admin', label: 'Requests' },
    { value: 'student', label: 'Student materials' },
    { value: 'teacher', label: 'Teacher updates' }
];

const Notifications = ({ role }) => {
    const [data, setData] = useState({});
    const [errors, setErrors] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState('all');

    useEffect(() => {
        let isMounted = true;
        const sources = role === 'admin'
            ? ADMIN_SOURCES
            : [{ key: role === 'student' ? 'notes' : 'attendance', path: role === 'student' ? '/notes' : '/attendance/mine' }];

        async function loadNotifications() {
            const results = await Promise.all(sources.map(async (source) => {
                try {
                    return { key: source.key, value: await apiRequest(source.path) };
                } catch (error) {
                    return { key: source.key, error: getMessage(error) };
                }
            }));
            if (!isMounted) return;
            const nextData = {};
            const nextErrors = [];
            results.forEach((result) => {
                if (result.error) nextErrors.push(result.error);
                else nextData[result.key] = result.value;
            });
            setData(nextData);
            setErrors(nextErrors);
            setIsLoading(false);
        }

        loadNotifications();
        const refreshTimer = window.setInterval(loadNotifications, 30000);
        return () => {
            isMounted = false;
            window.clearInterval(refreshTimer);
        };
    }, [role]);

    const notifications = useMemo(() => toNotifications(role, data)
        .sort((left, right) => new Date(right.date || 0) - new Date(left.date || 0)), [data, role]);
    const visibleNotifications = filter === 'all'
        ? notifications
        : notifications.filter((notification) => notification.audience === filter);

    async function refresh() {
        setIsLoading(true);
        const sources = role === 'admin'
            ? ADMIN_SOURCES
            : [{ key: role === 'student' ? 'notes' : 'attendance', path: role === 'student' ? '/notes' : '/attendance/mine' }];
        const results = await Promise.all(sources.map(async (source) => {
            try {
                return { key: source.key, value: await apiRequest(source.path) };
            } catch (error) {
                return { key: source.key, error: getMessage(error) };
            }
        }));
        const nextData = {};
        const nextErrors = [];
        results.forEach((result) => {
            if (result.error) nextErrors.push(result.error);
            else nextData[result.key] = result.value;
        });
        setData(nextData);
        setErrors(nextErrors);
        setIsLoading(false);
    }

    return (
        <section className="notifications-panel" aria-labelledby="notifications-heading">
            <header className="notifications-header">
                <div>
                    <p className="notifications-kicker">{role.toUpperCase()} NOTIFICATIONS</p>
                    <h2 id="notifications-heading"><NotificationsActive /> Notifications</h2>
                    <p>{role === 'admin'
                        ? 'Requests, student materials, and teacher updates across all panels.'
                        : role === 'student'
                            ? 'New notes and learning materials available to you.'
                            : 'Updates from your teacher workspace.'}</p>
                </div>
                <button className="notifications-refresh" type="button" onClick={refresh} disabled={isLoading}>
                    <Refresh /> {isLoading ? 'Refreshing…' : 'Refresh'}
                </button>
            </header>
            {role === 'admin' && (
                <div className="notifications-filters" aria-label="Filter notifications">
                    {filters.map((option) => (
                        <button
                            type="button"
                            key={option.value}
                            aria-pressed={filter === option.value}
                            onClick={() => setFilter(option.value)}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            )}
            {errors.map((error, index) => <p className="notifications-error" role="alert" key={`${index}-${error}`}>{error}</p>)}
            {isLoading && notifications.length === 0 ? (
                <p className="notifications-empty">Loading notifications…</p>
            ) : visibleNotifications.length ? (
                <ul className="notifications-list">
                    {visibleNotifications.map((notification) => (
                        <li className={`notification-item notification-item-${notification.audience}`} key={notification.id}>
                            <span className="notification-marker" aria-hidden="true" />
                            <div>
                                <span className="notification-category">
                                    {notification.audience === 'student' ? 'Student materials' : notification.audience === 'teacher' ? 'Teacher updates' : 'Admin requests'}
                                </span>
                                <h3>{notification.title}</h3>
                                <p>{notification.message}</p>
                                <time dateTime={notification.date || undefined}>{formatDate(notification.date)}</time>
                                {notification.to && <Link to={notification.to}>Open materials</Link>}
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="notifications-empty">{errors.length ? 'Notifications could not be loaded from every source.' : 'No notifications yet.'}</p>
            )}
        </section>
    );
};

export default Notifications;
