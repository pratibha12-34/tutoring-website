self.addEventListener('push', (event) => {
    let payload = {};
    try {
        payload = event.data ? event.data.json() : {};
    } catch {
        payload = { body: event.data?.text() || '' };
    }

    event.waitUntil(self.registration.showNotification(payload.title || 'Garvit admin update', {
        body: payload.body || 'A new admin update is available.',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: payload.tag,
        data: { url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/admin' }
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = new URL(event.notification.data?.url || '/admin', self.location.origin);
    if (targetUrl.origin !== self.location.origin) return;

    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
        const existingWindow = windows.find((client) => new URL(client.url).origin === self.location.origin);
        if (existingWindow) {
            await existingWindow.navigate(targetUrl.href);
            return existingWindow.focus();
        }
        return self.clients.openWindow(targetUrl.href);
    }));
});
