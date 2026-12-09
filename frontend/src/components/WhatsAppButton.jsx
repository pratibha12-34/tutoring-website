const WHATSAPP_NUMBER = '919479973696';
const WHATSAPP_MESSAGE = 'Hello Garvit, I would like to know more.';

const WhatsAppButton = () => (
    <a
        className="whatsapp-float"
        href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Garvit on WhatsApp"
        title="Chat on WhatsApp"
    >
        <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16.04 3A12.62 12.62 0 0 0 5.2 22.28L3.5 28.5l6.38-1.67A12.64 12.64 0 1 0 16.04 3Zm7.42 18.02c-.31.87-1.82 1.66-2.54 1.77-.66.1-1.49.14-2.4-.15-.55-.17-1.27-.41-2.18-.8a20.47 20.47 0 0 1-6.62-5.82c-1.3-1.77-2.17-3.95-2.17-6.2 0-2.24 1.18-3.34 1.6-3.79.42-.45.92-.56 1.23-.56.31 0 .62 0 .89.03.29.01.67-.11 1.05.8.39.94 1.32 3.24 1.44 3.47.11.23.18.5.04.8-.14.31-.21.49-.42.75-.21.27-.44.6-.62.81-.21.23-.43.48-.18.94.24.46 1.09 1.8 2.34 2.91 1.61 1.44 2.97 1.89 3.39 2.1.42.21.67.18.92-.11.25-.28 1.05-1.23 1.33-1.65.28-.42.56-.35.94-.21.38.14 2.41 1.14 2.82 1.35.42.21.69.31.8.49.1.18.1 1.05-.21 1.92Z" />
        </svg>
        <span>WhatsApp</span>
    </a>
);

export default WhatsAppButton;
