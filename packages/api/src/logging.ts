import winston from "winston";
import config from "config";
import morgan from "morgan";
import type { INestApplication } from "@nestjs/common";
import type { Request } from "express";

/** winston: leesbaar naar de console, niveau uit config `logLevel` */
export function configureLogging() {
  const customFormat = winston.format.printf(({ level, message, timestamp, ...metadata }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }
    return msg;
  });

  winston.configure({
    format: winston.format.combine(winston.format.timestamp(), winston.format.errors({ stack: true })),
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
          winston.format.errors({ stack: true }),
          customFormat,
        ),
        level: config.get("logLevel"),
      }),
    ],
    exitOnError: false,
  });
  winston.info("Winston logging initialized");

  process.on("unhandledRejection", (ex: Error) => winston.error("Unhandled Rejection:", ex));
  process.on("uncaughtException", (ex: Error) => winston.error("Uncaught Exception:", ex));
}

/** HTTP-requests loggen (config `enableHttpLogging`), wachtwoorden gemaskeerd */
export function configureHttpLogging(app: INestApplication) {
  const enabled = config.has("enableHttpLogging") && config.get<boolean>("enableHttpLogging");
  winston.info(`HTTP logging is ${enabled ? "enabled" : "disabled"}`);
  if (!enabled) return;

  morgan.token("body", (req: Request) => {
    if (req.method === "GET" || !req.body || !Object.keys(req.body).length) return "";
    const sanitized = { ...req.body };
    if (sanitized.password) sanitized.password = "***";
    return JSON.stringify(sanitized);
  });
  app.use(
    morgan(":method :url :status :response-time ms - :res[content-length] :body", {
      stream: { write: (message: string) => winston.info(message.trim()) },
    }),
  );
}
