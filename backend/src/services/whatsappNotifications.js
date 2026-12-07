let configurationWarningLogged = false;

function getWhatsAppConfiguration() {
    const required = {
        WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN?.trim(),
        WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
        WHATSAPP_ADMIN_PHONE: process.env.WHATSAPP_ADMIN_PHONE?.trim()
    };
    const missing = Object.entries(required)
        .filter(([, value]) => !value)
        .map(([name]) => name);

    if (missing.length) return { error: `Missing ${missing.join(', ')}` };
    if (!/^\+?[1-9]\d{7,14}$/.test(required.WHATSAPP_ADMIN_PHONE)) {
        return { error: 'WHATSAPP_ADMIN_PHONE must be an international phone number.' };
    }

    const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || 'v23.0';
    if (!/^v\d+\.\d+$/.test(apiVersion)) {
        return { error: 'WHATSAPP_GRAPH_API_VERSION must use the format vNN.N.' };
    }

    return {
        value: {
            accessToken: required.WHATSAPP_ACCESS_TOKEN,
            phoneNumberId: required.WHATSAPP_PHONE_NUMBER_ID,
            adminPhone: required.WHATSAPP_ADMIN_PHONE,
            templateName: process.env.WHATSAPP_TEMPLATE_NAME?.trim() || 'garvit_admin_alert',
            templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US',
            apiVersion
        }
    };
}

async function sendAdminWhatsAppAlert(message, options = {}) {
    const configuration = getWhatsAppConfiguration();
    if (configuration.error) {
        if (!configurationWarningLogged) {
            console.warn(`WhatsApp admin notifications are unavailable: ${configuration.error}`);
            configurationWarningLogged = true;
        }
        return false;
    }

    const { accessToken, phoneNumberId, adminPhone, templateName, templateLanguage, apiVersion } = configuration.value;
    const parts = [String(message).replace(/\s+/g, ' ').trim()];
    const frontendUrl = process.env.FRONTEND_URL?.trim();
    if (frontendUrl && /^https?:\/\//.test(frontendUrl)) {
        try {
            const adminUrl = new URL('/admin?tab=notifications', frontendUrl);
            if (options.highlight) adminUrl.searchParams.set('highlight', options.highlight);
            parts.push(`Open mobile admin: ${adminUrl.toString()}`);
        } catch {
            // Keep the alert usable even if FRONTEND_URL is malformed.
        }
    }
    if (options.actionType && options.actionId) {
        parts.push(`Reply APPROVE ${options.actionType.toUpperCase()} ${options.actionId} or REJECT ${options.actionType.toUpperCase()} ${options.actionId}.`);
    }
    const alertText = parts.join(' ').slice(0, 900);
    if (!alertText) return false;

    try {
        const response = await fetch(
            `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    recipient_type: 'individual',
                    to: adminPhone,
                    type: 'template',
                    template: {
                        name: templateName,
                        language: { code: templateLanguage },
                        components: [{
                            type: 'body',
                            parameters: [{ type: 'text', text: alertText }]
                        }]
                    }
                }),
                signal: AbortSignal.timeout(10000)
            }
        );

        if (!response.ok) {
            console.error(`WhatsApp admin notification failed with HTTP ${response.status}.`);
            return false;
        }
        return true;
    } catch (error) {
        console.error('Could not send WhatsApp admin notification:', error.message);
        return false;
    }
}

module.exports = { sendAdminWhatsAppAlert };
