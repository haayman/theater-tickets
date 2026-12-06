import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { securityHeaders } from "./common/security-headers.js";
import { LegacyExceptionsFilter } from "./common/exceptions.filter.js";
import { validationPipe } from "./common/validation.js";

/** instellingen die zowel in productie als in de tests gelden */
export function configureApp(app: INestApplication) {
  // req.ip is de bezoeker, niet de proxy: de site (Nuxt) staat er als enige proxy
  // voor en stuurt X-Forwarded-For van de reverse proxy door (zie README.md)
  (app as NestExpressApplication).set("trust proxy", 1);
  // geen CORS: de browser komt altijd via de site (dezelfde origin) bij de API
  app.use(securityHeaders());
  // de cookies in req.cookies (sessie, queue-overzicht)
  app.use(cookieParser());
  app.useGlobalFilters(new LegacyExceptionsFilter());
  app.useGlobalPipes(validationPipe());
  app.enableShutdownHooks();
  return app;
}
