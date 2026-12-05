import { useEffect, useState } from 'react';
import { Star, StarBorder } from '@mui/icons-material';
import { Link } from 'react-router-dom';
import { apiRequest } from './api.js';
import { useAuth } from './auth-context.js';
import './RatingWidget.css';

const RatingWidget = ({ itemType, itemId, ratingAverage = 0, ratingCount = 0, compact = false }) => {
    const { user } = useAuth();
    const userKey = user ? `${user.username}:${user.role}` : '';
    const itemKey = `${itemType}:${itemId}:${userKey}`;
    const summaryKey = `${itemType}:${itemId}`;
    const [ratingLookup, setRatingLookup] = useState({ key: '', rating: null, error: '' });
    const [summaryOverride, setSummaryOverride] = useState(null);
    const [feedback, setFeedback] = useState({ key: '', error: '', notice: '' });
    const [hoverRating, setHoverRating] = useState(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const isLookupCurrent = ratingLookup.key === itemKey;
    const myRating = isLookupCurrent ? ratingLookup.rating : null;
    const summary = summaryOverride?.key === summaryKey
        ? summaryOverride
        : { average: Number(ratingAverage) || 0, count: Number(ratingCount) || 0 };
    const isLoading = Boolean(userKey) && !isLookupCurrent;
    const error = (isLookupCurrent ? ratingLookup.error : '')
        || (feedback.key === itemKey ? feedback.error : '');
    const notice = feedback.key === itemKey ? feedback.notice : '';
    const label = itemType === 'course' ? 'course' : 'batch';

    useEffect(() => {
        let isMounted = true;
        if (!userKey || !itemId) return () => {
            isMounted = false;
        };
        apiRequest(`/ratings/${itemType}/${encodeURIComponent(itemId)}/mine`)
            .then((result) => {
                if (isMounted) setRatingLookup({ key: itemKey, rating: result.rating, error: '' });
            })
            .catch((requestError) => {
                if (isMounted) setRatingLookup({ key: itemKey, rating: null, error: requestError.message });
            });
        return () => {
            isMounted = false;
        };
    }, [itemId, itemKey, itemType, userKey]);

    async function submitRating(value) {
        setFeedback({ key: itemKey, error: '', notice: '' });
        setIsSubmitting(true);
        try {
            const result = await apiRequest(`/ratings/${itemType}/${encodeURIComponent(itemId)}`, {
                method: 'POST',
                body: JSON.stringify({ rating: value })
            });
            setRatingLookup({ key: itemKey, rating: result.rating, error: '' });
            setSummaryOverride({
                key: summaryKey,
                average: result.ratingAverage,
                count: result.ratingCount
            });
            setFeedback({ key: itemKey, error: '', notice: 'Thanks for rating!' });
        } catch (requestError) {
            setFeedback({
                key: itemKey,
                error: requestError instanceof Error ? requestError.message : 'Could not save your rating.',
                notice: ''
            });
        } finally {
            setIsSubmitting(false);
        }
    }

    const shownRating = hoverRating || myRating || 0;
    return (
        <section className={`rating-widget${compact ? ' rating-widget-compact' : ''}`} aria-label={`${label} ratings`}>
            <div className="rating-summary">
                <div className="rating-stars rating-summary-stars" aria-label={`${summary.average.toFixed(1)} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((value) => (
                        value <= Math.round(summary.average)
                            ? <Star key={value} aria-hidden="true" />
                            : <StarBorder key={value} aria-hidden="true" />
                    ))}
                </div>
                <span>
                    {summary.count
                        ? `${summary.average.toFixed(1)} · ${summary.count} ${summary.count === 1 ? 'rating' : 'ratings'}`
                        : 'No ratings yet'}
                </span>
            </div>
            <div className="rating-submission">
                {!user ? (
                    <Link to="/login">Sign in to rate</Link>
                ) : myRating !== null ? (
                    <span className="rating-submission-status">You rated {myRating}/5 · ratings are final</span>
                ) : (
                    <>
                        <span className="rating-submission-label">
                            {isLoading ? 'Checking your rating…' : `Rate this ${label}`}
                        </span>
                        <div
                            className="rating-stars rating-input-stars"
                            role="group"
                            aria-label={`Rate this ${label} from 1 to 5 stars`}
                            onMouseLeave={() => setHoverRating(0)}
                        >
                            {[1, 2, 3, 4, 5].map((value) => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                                    aria-pressed={myRating === value}
                                    disabled={isLoading || isSubmitting}
                                    onMouseEnter={() => setHoverRating(value)}
                                    onFocus={() => setHoverRating(value)}
                                    onBlur={() => setHoverRating(0)}
                                    onClick={() => submitRating(value)}
                                >
                                    {value <= shownRating
                                        ? <Star aria-hidden="true" />
                                        : <StarBorder aria-hidden="true" />}
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>
            {error && <p className="rating-message rating-error" role="alert">{error}</p>}
            {notice && <p className="rating-message rating-notice" role="status">{notice}</p>}
        </section>
    );
};

export default RatingWidget;
