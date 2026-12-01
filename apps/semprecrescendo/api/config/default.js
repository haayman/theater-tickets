const path = require("path");

/**
 * Gedeelde instellingen voor Sempre Crescendo (staat in git).
 *
 * Geheimen staan NIET hier maar in development.js / production.js (gitignored):
 * database, payment.mollie_key, mail_transport.auth en jwtPrivateKey.
 * Volgorde: packages/api-nest/config/default.js < dit bestand < <NODE_ENV>.js
 */
module.exports = {
  name: "semprecrescendo",

  redis: {
    host: "linux",
  },

  email: {
    afzender: "Sempre Crescendo",
    afzender_email: "tickets@semprecrescendo-diepenveen.nl",
    subject_prefix: "[Sempre Crescendo]",
  },

  email_roots: [
    // app-specifieke templates (gaan voor)
    path.resolve(__dirname, "..", "emails"),
    // gedeelde templates
    path.resolve(__dirname, "..", "..", "..", "..", "packages", "api-nest", "emails"),
  ],

  // aantal dagen voor de uitvoering waarbinnen kaarten niet meer worden terugbetaald
  teruggave_termijn: 21,
};
