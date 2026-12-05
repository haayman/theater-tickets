/**
 * Start de API. De organisatie volgt uit de omgeving: THEME_DIR (thema en
 * mailtemplates) en NODE_CONFIG_DIR (instellingen), zie config/default.js.
 */
import config from "config";
import winston from "winston";
import { bootstrap } from "./main.js";

await bootstrap();
winston.info(`mailtemplates: ${config.get<string[]>("email_roots").join(", ")}`);
