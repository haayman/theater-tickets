import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { LegacyExceptionsFilter } from "./common/exceptions.filter.js";
import { validationPipe } from "./common/validation.js";

/** instellingen die zowel in productie als in de tests gelden */
export function configureApp(app: INestApplication) {
  app.enableCors();
  // de cookies in req.cookies (sessie, queue-overzicht)
  app.use(cookieParser());
  app.useGlobalFilters(new LegacyExceptionsFilter());
  app.useGlobalPipes(validationPipe());
  app.enableShutdownHooks();
  return app;
}
