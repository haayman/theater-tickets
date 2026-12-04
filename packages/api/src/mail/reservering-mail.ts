import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import config from "config";
import { format } from "date-fns";
import { nl } from "date-fns/locale";
import winston from "winston";
import { Mailer } from "./mailer.js";
import { formatMoney } from "../helpers/money.js";
import { getRoot } from "../helpers/urls.js";
import { paymentStatusLabel } from "../helpers/payment-status.js";
import type { Reservering } from "../entities/Reservering.js";

/** zoek een (partial) template in de email_roots; app-specifieke roots gaan voor */
export function findTemplate(path: string) {
  const roots = config.get<string[]>("email_roots");
  if (!extname(path)) {
    path += ".ejs";
  }
  for (const root of roots) {
    const file = resolve(root, path);
    if (existsSync(file)) {
      winston.debug(`found file: ${file}`);
      return file;
    }
  }
}

/** parameters voor de reserveringsmails (index.ejs met de gekozen template) */
export function reserveringMailParams(reservering: Reservering, templateName: string, params = {}) {
  // siteUrl: voor plaatjes van de site in de mail (het logo)
  return { ...params, template: templateName, reservering, format, nl, formatMoney, paymentStatusLabel, findTemplate, siteUrl: getRoot() };
}

/** de mails over een reservering; alleen deze zijn online te bekijken (de naam komt uit de url) */
export const RESERVERING_TEMPLATES = [
  "ticket",
  "confirmationPayment",
  "tekoop",
  "wachtlijst",
  "uit_wachtlijst",
  "verkocht",
  "paymentFailure",
  "teruggestort",
] as const;

export const isReserveringTemplate = (name: string) => (RESERVERING_TEMPLATES as readonly string[]).includes(name);

export class ReserveringMail {
  /** de mail zoals de bezoeker hem krijgt (voor in de browser) */
  static render(reservering: Reservering, templateName: string, params = {}) {
    return new Mailer().setTemplate("index").render(reserveringMailParams(reservering, templateName, params));
  }
}
