import "reflect-metadata";
import winston from "winston";

process.env.NODE_ENV = "test";
// node-config: gedeelde defaults + testconfig uit dit package
process.env.NODE_CONFIG_DIR = new URL("../config", import.meta.url).pathname;

// mails niet versturen maar vastleggen: nodemailerMock.mock.getSentMail()
vi.mock("nodemailer", async () => {
  const nodemailerMock = (await import("nodemailer-mock")).default;
  return { ...nodemailerMock, default: nodemailerMock };
});

// logging in tests: alleen waarschuwingen en fouten (LOG_LEVEL=debug voor meer)
winston.add(new winston.transports.Console({ level: process.env.LOG_LEVEL || "warn" }));
