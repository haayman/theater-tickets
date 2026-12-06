import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import config from "config";
import winston from "winston";
import { AppModule } from "./app.module.js";
import { configureApp } from "./app.js";
import { configureHttpLogging, configureLogging } from "./logging.js";
import { startTunnel } from "./tunnel.js";
import { runMigrations } from "./database/run-migrations.js";

/** start de API op config `server.port` */
export async function bootstrap() {
  configureLogging();
  logOmgeving();
  // vóór de app: de queues gaan meteen aan het werk en verwachten het nieuwe schema
  await runMigrations(databaseConnection());

  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  configureHttpLogging(app);
  configureApp(app);

  const port = config.get<number>("server.port") || 3000;
  await app.listen(port, "0.0.0.0");
  winston.info(`API luistert op poort ${port}`);

  const sluitTunnel = await startTunnel();
  if (sluitTunnel) {
    process.once("SIGTERM", sluitTunnel);
    process.once("SIGINT", sluitTunnel);
  }
  return app;
}

function databaseConnection() {
  const { host, port, database, user, password } = config.get<{
    host: string;
    port?: number;
    database: string;
    user: string;
    password: string;
  }>("database.connection");
  return { host, port, database, user, password };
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
