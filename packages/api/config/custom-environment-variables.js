/**
 * Koppeling van omgevingsvariabelen (o.a. uit apps/<app>/.env) aan de config.
 * Een variabele die niet gezet is, laat de waarde uit de configbestanden staan.
 */
const number = (name) => ({ __name: name, __format: "number" });
const boolean = (name) => ({ __name: name, __format: "boolean" });

module.exports = {
  name: "APP_NAME",
  logLevel: "LOG_LEVEL",
  enableHttpLogging: boolean("ENABLE_HTTP_LOGGING"),

  database: {
    connection: {
      host: "DB_HOST",
      port: number("DB_PORT"),
      database: "DB_NAME",
      user: "DB_USER",
      password: "DB_PASSWORD",
    },
    debug: boolean("DB_DEBUG"),
  },

  redis: {
    host: "REDIS_HOST",
    port: number("REDIS_PORT"),
    db: number("REDIS_DB"),
  },

  payment: {
    mollie_key: "MOLLIE_KEY",
  },

  jwtPrivateKey: "JWT_PRIVATE_KEY",

  useLocaltunnel: boolean("USE_LOCALTUNNEL"),
  localtunnel: {
    subdomain: "LOCALTUNNEL_SUBDOMAIN",
    port: number("LOCALTUNNEL_PORT"),
  },

  server: {
    url: "SERVER_URL",
    bank: "SERVER_BANK",
    port: number("API_PORT"),
  },

  mail_transport: {
    host: "MAIL_HOST",
    port: number("MAIL_PORT"),
    secure: boolean("MAIL_SECURE"),
    auth: {
      user: "MAIL_USER",
      pass: "MAIL_PASSWORD",
    },
  },

  email: {
    afzender: "EMAIL_AFZENDER",
    afzender_email: "EMAIL_AFZENDER_EMAIL",
    subject_prefix: "EMAIL_SUBJECT_PREFIX",
    bcc: "EMAIL_BCC",
    alwaysTo: "EMAIL_ALWAYS_TO",
  },

  teruggave_termijn: number("TERUGGAVE_TERMIJN"),

  // overzicht van de queues op /api/queues (alleen als beide gezet zijn)
  bullBoard: {
    user: "BULLBOARD_USER",
    password: "BULLBOARD_PASSWORD",
  },
};
