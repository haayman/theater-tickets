import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import type { Response } from "express";
import winston from "winston";

/**
 * Houdt de foutresponses gelijk aan de oude Express-app:
 * - HttpException met een string: status + platte tekst
 * - overige fouten: 500 (met details buiten productie)
 */
@Catch()
export class LegacyExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      res.status(exception.getStatus());
      return typeof body === "string" ? res.send(body) : res.json(body);
    }

    winston.error((exception as Error)?.stack ?? exception);
    if (process.env.ENV !== "live") {
      res.status(500).send(JSON.stringify(exception, Object.getOwnPropertyNames(exception ?? {})));
    } else {
      res.status(500).send("Er ging iets goed fout helaas");
    }
  }
}

/** kort voor `throw new HttpException(message, status)` met een tekstbody */
export function fail(status: number, message: string): never {
  throw new HttpException(message, status);
}
