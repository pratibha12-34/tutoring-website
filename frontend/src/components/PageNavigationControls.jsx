import { useEffect, useRef, useState } from 'react';
import { ArrowBack, ArrowForward, HomeOutlined } from '@mui/icons-material';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

const PageNavigationControls = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const navigationType = useNavigationType();
    const lastLocationKey = useRef(location.key);
    const [history, setHistory] = useState(() => ({ entries: [location.key], index: 0 }));

    useEffect(() => {
        if (lastLocationKey.current === location.key) return;
        lastLocationKey.current = location.key;

        setHistory((current) => {
            const existingIndex = current.entries.indexOf(location.key);
            if (navigationType === 'POP' && existingIndex >= 0) {
                return { ...current, index: existingIndex };
            }

            const entries = current.entries.slice(0, current.index + 1);
            if (navigationType === 'REPLACE') {
                entries[current.index] = location.key;
                return { entries, index: current.index };
            }
            if (entries[entries.length - 1] !== location.key) entries.push(location.key);
            return { entries, index: entries.length - 1 };
        });
    }, [location.key, navigationType]);

    return (
        <nav className="page-navigation-controls" aria-label="Page navigation">
            <button type="button" onClick={() => navigate(-1)} disabled={history.index === 0} aria-label="Go to previous page" title="Previous page">
                <ArrowBack aria-hidden="true" />
            </button>
            <button type="button" onClick={() => navigate('/')} disabled={location.pathname === '/'} aria-label="Go to home page" title="Home">
                <HomeOutlined aria-hidden="true" />
            </button>
            <button type="button" onClick={() => navigate(1)} disabled={history.index >= history.entries.length - 1} aria-label="Go to next page" title="Next page">
                <ArrowForward aria-hidden="true" />
            </button>
        </nav>
    );
};

export default PageNavigationControls;
