import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import config from "config";
import winston from "winston";
import { AppModule } from "./app.module.js";
import { configureApp } from "./app.js";
import { configureHttpLogging, configureLogging } from "./logging.js";

/** start de API op config `server.port` */
export async function bootstrap() {
  configureLogging();

  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  configureHttpLogging(app);
  configureApp(app);

  const port = config.get<number>("server.port") || 3000;
  await app.listen(port, "0.0.0.0");
  winston.info(`API luistert op poort ${port}`);
  return app;
}
