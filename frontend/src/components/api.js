const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? 'http://localhost:5000' : '/api');
const AUTH_STORAGE_KEY = 'brightpath-auth';

function getAuthToken() {
    const storedAuth = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!storedAuth) return '';
    try {
        return JSON.parse(storedAuth).token || '';
    } catch {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
        throw new Error('Saved sign-in data is invalid. Sign in again.');
    }
}

function getRequestHeaders(options, token) {
    const headers = new Headers(options.headers || {});
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    return headers;
}

async function sendRequest(path, options, token) {
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers: getRequestHeaders(options, token)
        });
    } catch {
        throw new Error('Could not reach the server. Check that the backend is running.');
    }

    if (!response.ok) {
        if (response.status === 401 && token) {
            window.localStorage.removeItem(AUTH_STORAGE_KEY);
            window.dispatchEvent(new CustomEvent('brightpath-auth-expired'));
        }
        const contentType = response.headers.get('content-type') || '';
        const result = contentType.includes('application/json') ? await response.json() : null;
        const message = result?.error || (response.status === 429
            ? 'The server is receiving too many requests. Please wait a moment and try again.'
            : `Request failed (HTTP ${response.status}).`);
        throw new Error(message);
    }
    return response;
}

export async function apiRequest(path, options = {}) {
    const token = getAuthToken();
    const response = await sendRequest(path, options, token);

    const contentType = response.headers.get('content-type') || '';
    const result = contentType.includes('application/json')
        ? await response.json()
        : null;
    if (!result && response.status !== 204) {
        throw new Error('The server returned an unexpected response.');
    }
    return result;
}

export async function apiRequestBlob(path, options = {}) {
    const token = getAuthToken();
    const response = await sendRequest(path, options, token);
    return response.blob();
}

export { API_BASE };
