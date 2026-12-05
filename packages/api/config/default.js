const fs = require("fs");
const path = require("path");

/**
 * Gedeelde configuratie voor alle apps.
 *
 * Per app staan de waarden in apps/<app>/.env (en optioneel .env.<NODE_ENV>),
 * één niveau boven api/ en client/. Zie custom-environment-variables.js voor
 * welke variabele bij welke instelling hoort, en apps/<app>/.env.example.
 *
 * Volgorde (laatste wint): dit bestand < config/<NODE_ENV>.js < apps/<app>/api/config/*.js
 * < variabelen uit .env / de omgeving.
 */
const appRoot = path.resolve(process.cwd(), "..");
for (const file of [`.env.${process.env.NODE_ENV}`, ".env"]) {
  // bestaande omgevingsvariabelen worden niet overschreven
  require("dotenv").config({ path: path.join(appRoot, file), quiet: true });
}

// app-specifieke mailtemplates (apps/<app>/api/emails) gaan voor de gedeelde
const appEmails = path.resolve(process.cwd(), "emails");

// kleuren en lettertype van de organisatie (apps/<app>/theme.json), gedeeld met de site
const appTheme = path.resolve(process.cwd(), "..", "theme.json");

module.exports = {
  name: "theater-tickets",
  logLevel: "info",
  enableHttpLogging: false,

  // database: geen defaults, alleen via .env (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)
  // database: {
  //   connection: { host, port, database, user, password },
  //   debug: false,
  // },

  redis: {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    port: 6379,
    host: "localhost",
    family: 4,
    db: 0,
  },

  // payment.mollie_key: alleen via .env (MOLLIE_KEY)
  // jwtPrivateKey: alleen via .env (JWT_PRIVATE_KEY)

  server: {
    url: "http://localhost:3000",
    bank: "http://localhost:3000", // basis-URL voor Mollie-webhooks
    port: 3000,
  },

  // alleen tijdens ontwikkelen: de Mollie-webhook via een localtunnel naar de
  // frontend op localhost (die stuurt /api door naar de API); de redirect na
  // betalen gaat gewoon naar server.url
  useLocaltunnel: false,
  localtunnel: {
    port: 3000, // poort van `nuxt dev`
  },

  mail_transport: {},

  email: {
    afzender: "Theater Tickets",
    afzender_email: "noreply@example.com",
    subject_prefix: "[Theater]",
  },

  // geen bestand: de mails in de neutrale basis-opmaak
  theme_file: fs.existsSync(appTheme) ? appTheme : null,

  email_roots: [
    ...(fs.existsSync(appEmails) ? [appEmails] : []),
    path.resolve(__dirname, "..", "emails"),
  ],

  // aantal dagen voor de uitvoering waarbinnen kaarten niet meer worden terugbetaald
  teruggave_termijn: 14,
};
