import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import config from "config";
import winston from "winston";
import { AppModule } from "./app.module.js";
import { configureApp } from "./app.js";
import { configureHttpLogging, configureLogging } from "./logging.js";
import { startTunnel } from "./tunnel.js";

/** start de API op config `server.port` */
export async function bootstrap() {
  configureLogging();
  logOmgeving();

  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  configureHttpLogging(app);
  configureApp(app);

  const port = config.get<number>("server.port") || 3000;
  await app.listen(port, "0.0.0.0");
  winston.info(`API luistert op poort ${port}`);

  const sluitTunnel = await startTunnel(port);
  if (sluitTunnel) {
    process.once("SIGTERM", sluitTunnel);
    process.once("SIGINT", sluitTunnel);
  }
  return app;
}

/** in één oogopslag zien in welke omgeving de API draait */
function logOmgeving() {
  const db = config.get<{ host: string; port?: number; database: string }>("database.connection");
  const redis = config.get<{ host: string; port: number }>("redis");
  winston.info(`omgeving: ${process.env.NODE_ENV || "(NODE_ENV niet gezet)"} (${config.get("name")})`);
  winston.info(`   database: ${db.database} op ${db.host}${db.port ? `:${db.port}` : ""}`);
  winston.info(`   redis:    ${redis.host}:${redis.port}`);
  winston.info(`   url:      ${config.get("server.url")}`);
}
