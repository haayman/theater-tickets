import helmet from "helmet";

/**
 * Security headers voor alle antwoorden van de API (helmet). De browser komt via
 * de site (dezelfde origin) bij de API; HTML geeft de API alleen voor het
 * queue-overzicht (bull-board, in een iframe in het beheer) en de online versie
 * van een mail. Daarom: scripts alleen van de eigen origin, inline styles en
 * lettertypes van Google Fonts toegestaan, afbeeldingen ook via https.
 */
export const securityHeaders = () =>
  helmet({
    contentSecurityPolicy: {
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
        "img-src": ["'self'", "data:", "https:"],
        "connect-src": ["'self'"],
        // alleen de eigen site mag pagina's van de API tonen (het queue-overzicht)
        "frame-ancestors": ["'self'"],
        "form-action": ["'self'"],
        "object-src": ["'none'"],
        // bull-board heeft een <base href="/api/queues/"> waar zijn scripts van afhangen
        "base-uri": ["'self'"],
        // de servers draaien achter https; HSTS regelt de rest
        "upgrade-insecure-requests": null,
      },
    },
    // de QR-code staat in de mails: een webmail in de browser laadt hem vanaf een ander domein
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });
