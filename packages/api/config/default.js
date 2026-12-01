const path = require("path");

// Gedeelde waardes staan in apps/<app>/.env (één niveau boven api/ en client/)
require("dotenv").config({ path: path.resolve(process.cwd(), "..", ".env"), quiet: true });

console.log('[CONFIG] Loading:', __filename);

module.exports = {
  name: "theater-tickets",
  enableHttpLogging: process.env.ENABLE_HTTP_LOGGING === "true", // default false
  logLevel: process.env.LOG_LEVEL || "info",
  database: {
    client: "mysql",
    connection: {
      host: "localhost",
      database: "tickets",
      user: "tickets",
      password: "CHANGE_ME",
    },
    debug: false,
  },
  redis: {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    port: 6379,
    host: "localhost",
    family: 4,
    db: 0,
  },

  // payment: {
  //   mollie_key: "CHANGE_ME",
  // },

  jwtPrivateKey: "CHANGE_ME",
  useLocaltunnel: false,
  server: {
    url: "http://localhost:3000",
    bank: "http://localhost:3000", // basis-URL voor Mollie-webhooks
    port: Number(process.env.API_PORT) || 3000,
  },
  mail_transport: {
    // debug: false,
    // logger: true,
    // sendmail: true,
    // path: "/usr/sbin/sendmail",
  },
  email: {
    afzender: "Theater Tickets",
    afzender_email: "noreply@example.com",
    //    alwaysTo: "test@example.com",
    // bcc: 'info@example.com',
    subject_prefix: "[Theater]",
  },

  email_roots: [
    // Default email templates in packages/api
    // Apps can override by providing org-specific email_roots in their config
    path.resolve(__dirname, "..", "emails"),
  ],

  // aantal dagen
  teruggave_termijn: 14,
};

