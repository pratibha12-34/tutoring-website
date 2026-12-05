import { useEffect, useState } from 'react';
import { apiRequest } from '../api.js';

const TeacherAccountDetails = () => {
    const [details, setDetails] = useState({ phone: '', upiVpa: '' });
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let isCurrent = true;
        apiRequest('/teachers/account')
            .then((result) => {
                if (isCurrent) setDetails({ phone: result.phone || '', upiVpa: result.upiVpa || '' });
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message);
            })
            .finally(() => {
                if (isCurrent) setIsLoading(false);
            });
        return () => { isCurrent = false; };
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setNotice('');
        setIsSaving(true);
        try {
            const result = await apiRequest('/teachers/account', {
                method: 'PATCH',
                body: JSON.stringify(details)
            });
            setDetails({ phone: result.phone || '', upiVpa: result.upiVpa || '' });
            setNotice(result.message);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <section className="teacher-account-panel" aria-labelledby="teacher-account-heading">
            <h2 id="teacher-account-heading">Contact and payment details</h2>
            <p className="teacher-account-help">Keep your phone number current. You can add or update your UPI ID whenever you are ready.</p>
            {error && <p className="teacher-account-error" role="alert">{error}</p>}
            {notice && <p className="teacher-account-notice" role="status">{notice}</p>}
            {isLoading ? <p>Loading your details…</p> : (
                <form className="teacher-account-form" onSubmit={handleSubmit}>
                    <label htmlFor="teacher-account-phone">Phone number
                        <input
                            id="teacher-account-phone"
                            type="tel"
                            autoComplete="tel"
                            maxLength={20}
                            value={details.phone}
                            onChange={(event) => setDetails((current) => ({ ...current, phone: event.target.value }))}
                            required
                        />
                    </label>
                    <label htmlFor="teacher-account-upi">UPI ID <span>(optional)</span>
                        <input
                            id="teacher-account-upi"
                            type="text"
                            autoComplete="off"
                            maxLength={100}
                            placeholder="name@bank"
                            value={details.upiVpa}
                            onChange={(event) => setDetails((current) => ({ ...current, upiVpa: event.target.value }))}
                        />
                    </label>
                    <button type="submit" disabled={isSaving}>
                        {isSaving ? 'Saving…' : 'Save details'}
                    </button>
                </form>
            )}
        </section>
    );
};

export default TeacherAccountDetails;
