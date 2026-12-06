import type { ExecutionContext } from "@nestjs/common";
import { hours, minutes, Throttle } from "@nestjs/throttler";
import type { Request } from "express";

/**
 * Rate limiting met @nestjs/throttler: per bezoeker (IP-adres) of, als iemand is
 * ingelogd, per gebruiker. Elke route telt apart. Een route zonder eigen limiet
 * valt onder de algemene limiet; de routes hieronder zijn duur of gevoelig.
 * Boven de limiet: 429 met een Retry-After-header.
 */

/** voor alle routes: ruim genoeg voor het beheer en de kassa */
export const DEFAULT_LIMIT = { limit: 300, ttl: minutes(1) };

const isLoggedIn = (context: ExecutionContext) => !!context.switchToHttp().getRequest<Request>().user;

/** inloggen: wachtwoorden raden */
export const LoginLimit = () => Throttle({ default: { limit: 10, ttl: minutes(15) } });

/** mails op verzoek van een bezoeker (wachtwoord vergeten, kaarten opnieuw sturen): geen mailbom */
export const MailLimit = () => Throttle({ default: { limit: 5, ttl: hours(1) } });

/** een nieuwe betaling bij Mollie aanmaken */
export const PaymentLimit = () => Throttle({ default: { limit: 20, ttl: hours(1) } });

/**
 * Reserveren: een bezoeker kan geen zaal vullen met nepreserveringen. Voor de
 * kassa en het beheer (ingelogd) geldt dat niet: die reserveren de hele avond.
 */
export const ReserveringLimit = () =>
  Throttle({ default: { limit: (context) => (isLoggedIn(context) ? 1000 : 20), ttl: hours(1) } });

/** sterkte van een wachtwoord berekenen (zxcvbn) kost rekentijd */
export const PasswordCheckLimit = () => Throttle({ default: { limit: 60, ttl: minutes(1) } });
