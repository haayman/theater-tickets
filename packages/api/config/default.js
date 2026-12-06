const fs = require("fs");
const path = require("path");

/**
 * Gedeelde configuratie voor alle organisaties.
 *
 * THEME_DIR wijst naar het thema van de organisatie (themes/<naam>, in de container
 * /theme): theme.json, public/ en eventueel emails/. Zonder THEME_DIR: de neutrale
 * basisopmaak.
 *
 * Volgorde (laatste wint): dit bestand < config/<NODE_ENV>.js < de andere mappen in
 * NODE_CONFIG_DIR (production.js, local.js) < omgevingsvariabelen (zie
 * custom-environment-variables.js).
 */
const themeDir = process.env.THEME_DIR ? path.resolve(process.env.THEME_DIR) : null;

// tijdens ontwikkelen staan de instellingen in themes/<naam>/.env (niet in git);
// bestaande omgevingsvariabelen worden niet overschreven
if (themeDir) {
  for (const file of [`.env.${process.env.NODE_ENV}`, ".env"]) {
    require("dotenv").config({ path: path.join(themeDir, file), quiet: true });
  }
}

const themeFile = (...parts) => {
  const file = themeDir && path.join(themeDir, ...parts);
  return file && fs.existsSync(file) ? file : null;
};

// mailtemplates van het thema gaan voor de gedeelde
const themeEmails = themeFile("emails");

// kleuren, lettertype en logo van de organisatie, gedeeld met de site
const themeJson = themeFile("theme.json");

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

  // kosten van de wachtwoord-hash (bcrypt, 2^rondes); oudere hashes met minder
  // rondes worden bij de volgende login opnieuw berekend
  bcryptRounds: 12,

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
  theme_file: themeJson,

  email_roots: [...(themeEmails ? [themeEmails] : []), path.resolve(__dirname, "..", "emails")],

  // aantal dagen voor de uitvoering waarbinnen kaarten niet meer worden terugbetaald
  teruggave_termijn: 14,
};
