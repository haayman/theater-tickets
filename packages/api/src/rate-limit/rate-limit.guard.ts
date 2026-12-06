import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";

/**
 * Telt per ingelogde gebruiker, anders per IP-adres. Zo deelt de kassa (vaak
 * achter één IP-adres met de bezoekers in de zaal) geen teller met anderen. Het
 * IP-adres is dat van de bezoeker, niet van de proxy: zie `trust proxy` in app.ts.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async getTracker(req: Request): Promise<string> {
    return req.user ? `user:${req.user.id}` : super.getTracker(req);
  }
}
