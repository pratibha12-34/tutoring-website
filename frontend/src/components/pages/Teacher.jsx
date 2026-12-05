import { useEffect, useState } from 'react';
import Subjects from '../layouts/Subjects';
import Attendance from '../layouts/Attendance';
import Teacher_sal from '../layouts/Teacher_salary';
import TeacherAccountDetails from '../layouts/TeacherAccountDetails.jsx';
import { AutoStories, School } from '@mui/icons-material';
import { apiRequest } from '../api.js';
import ThemeToggle from '../ThemeToggle.jsx';
import Notifications from './Notifications.jsx';
import './Dashboard.css';
import './Teacher.css';

const Teacher = () => {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [applicationStatus, setApplicationStatus] = useState('');
    const [applicationStatusError, setApplicationStatusError] = useState('');

    useEffect(() => {
        apiRequest('/teachers/application')
            .then((result) => setApplicationStatus(result.status))
            .catch((error) => setApplicationStatusError(error.message));
    }, []);

    if (applicationStatusError || !applicationStatus) {
        return (
            <main className="teacher-page teacher-application-status-page">
                <ThemeToggle />
                <section className="teacher-application-status-card" role={applicationStatusError ? 'alert' : 'status'}>
                    <span className="dashboard-kicker"><School /> TEACHER APPLICATION</span>
                    <h1>{applicationStatusError ? 'Unable to load your application status' : 'Checking your application…'}</h1>
                    {applicationStatusError && <p>{applicationStatusError}</p>}
                </section>
            </main>
        );
    }

    if (applicationStatus !== 'accepted') {
        const rejected = applicationStatus === 'rejected';
        return (
            <main className="teacher-page teacher-application-status-page">
                <ThemeToggle />
                <section className="teacher-application-status-card" role="status">
                    <span className="dashboard-kicker"><School /> TEACHER APPLICATION</span>
                    <h1>{rejected ? 'Your application was not approved' : 'Your application is under review'}</h1>
                    <p>{rejected
                        ? 'Your teacher features are unavailable. Please contact the administrator if you have questions.'
                        : 'You can sign in while the administrator reviews your application. Teacher dashboard features will be available after approval.'}</p>
                </section>
            </main>
        );
    }

    return(
        <main>
             <ThemeToggle />
             <div className="teacher-page">
           
            <header>
                
                <div className="dashboard-welcome">
                    <span className="dashboard-kicker"><School /> TEACHER WORKSPACE</span>
                    <h1>Make today a little brighter.</h1>
                    <p>Your classes, attendance and subjects all in one place.</p>
                </div>
                
                <div className="dashboard-header-icon"><AutoStories /></div>
            </header>
            <nav className="dashboard-tabs" aria-label="Teacher dashboard sections">
                <button type="button" aria-pressed={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')}>Dashboard</button>
                <button type="button" aria-pressed={activeTab === 'notifications'} onClick={() => setActiveTab('notifications')}>Notifications</button>
            </nav>
            {activeTab === 'notifications' ? <Notifications role="teacher" /> : <main>
                <Attendance/>
                <Subjects/>
                <section className="teacher-salary-panel" aria-label="Teacher salary">
                    <h2>Salary details</h2>
                    <Teacher_sal/>
                </section>
                <TeacherAccountDetails />
            </main>}

        </div>
        </main>
       
    )
}

export default Teacher;