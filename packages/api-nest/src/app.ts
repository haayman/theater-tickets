import type { INestApplication } from "@nestjs/common";
import { LegacyExceptionsFilter } from "./common/exceptions.filter.js";

/** instellingen die zowel in productie als in de tests gelden */
export function configureApp(app: INestApplication) {
  app.enableCors();
  app.useGlobalFilters(new LegacyExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
