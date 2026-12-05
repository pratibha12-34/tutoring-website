import { useEffect, useState } from 'react';
import { AccountCircle, DeleteOutlineOutlined, PhotoCameraOutlined } from '@mui/icons-material';
import { apiRequest } from '../api.js';
import { uploadProfilePhoto } from '../fileUploads.js';
import { useAuth } from '../auth-context.js';
import './StudentProfile.css';

const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const StudentProfile = () => {
    const { user } = useAuth();
    const [photo, setPhoto] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let isMounted = true;
        apiRequest('/students/profile/photo')
            .then((result) => {
                if (isMounted) setPhoto(result.photo);
            })
            .catch((requestError) => {
                if (isMounted) setError(requestError.message);
            })
            .finally(() => {
                if (isMounted) setIsLoading(false);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    async function handlePhotoChange(event) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        setError('');
        setNotice('');
        if (!PROFILE_PHOTO_TYPES.includes(file.type) || file.size <= 0 || file.size > PROFILE_PHOTO_MAX_BYTES) {
            setError('Choose a JPEG, PNG, or WebP photo up to 5 MB.');
            return;
        }

        setIsSaving(true);
        try {
            const result = await uploadProfilePhoto(file);
            setPhoto(result.photo);
            setNotice(result.message || 'Profile photo updated.');
        } catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : 'Could not upload your profile photo.');
        } finally {
            setIsSaving(false);
        }
    }

    async function removePhoto() {
        setError('');
        setNotice('');
        setIsSaving(true);
        try {
            const result = await apiRequest('/students/profile/photo', { method: 'DELETE' });
            setPhoto(null);
            setNotice(result.message);
        } catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : 'Could not remove your profile photo.');
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <section className="student-profile-panel" aria-labelledby="student-profile-heading">
            <header>
                <span className="section-icon icon-purple"><AccountCircle /></span>
                <div>
                    <h2 id="student-profile-heading">Student profile</h2>
                    <p>Add a profile photo so your account is easy to recognize.</p>
                </div>
            </header>
            <div className="student-profile-content">
                <div className="student-profile-avatar">
                    {photo?.url
                        ? <img src={photo.url} alt={`${user?.username || 'Student'} profile`} />
                        : <AccountCircle aria-hidden="true" />}
                </div>
                <div className="student-profile-details">
                    <strong>{user?.username || 'Student'}</strong>
                    <span>Student account</span>
                    <p>JPEG, PNG, or WebP · up to 5 MB</p>
                    <div className="student-profile-actions">
                        <label className={`student-profile-upload${isLoading || isSaving ? ' student-profile-upload-disabled' : ''}`}>
                            <PhotoCameraOutlined />
                            {isSaving ? 'Uploading…' : photo ? 'Change photo' : 'Add photo'}
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handlePhotoChange}
                                disabled={isLoading || isSaving}
                                aria-label="Upload student profile photo"
                            />
                        </label>
                        {photo && (
                            <button type="button" className="student-profile-remove" onClick={removePhoto} disabled={isLoading || isSaving}>
                                <DeleteOutlineOutlined /> Remove photo
                            </button>
                        )}
                    </div>
                </div>
            </div>
            {isLoading && <p className="student-profile-message" role="status">Loading profile photo…</p>}
            {error && <p className="student-profile-message student-profile-error" role="alert">{error}</p>}
            {notice && <p className="student-profile-message student-profile-notice" role="status">{notice}</p>}
        </section>
    );
};

export default StudentProfile;
