import winston from "winston";
import { runMigrations } from "../src/database/run-migrations.js";

/**
 * Eén keer voor alle tests: de lege testdatabase (zie scripts/test.sh) krijgt zijn
 * schema via de migraties, net als een nieuwe organisatie bij de eerste start.
 */
export default async function setup() {
  process.env.NODE_ENV = "test";
  // zoals test/setup.ts: alleen waarschuwingen en fouten
  winston.add(new winston.transports.Console({ level: process.env.LOG_LEVEL || "warn" }));
  process.env.NODE_CONFIG_DIR = new URL("../config", import.meta.url).pathname;
  const config = (await import("config")).default;
  const { host, port, database, user, password } = config.get<Record<string, string>>("database.connection");
  await runMigrations({ host, port: +port, database, user, password });
}
