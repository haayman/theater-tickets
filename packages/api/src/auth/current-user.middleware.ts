import { Injectable, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import config from "config";
import { ACCESS_TOKEN_SCOPE, type AccessTokenPayload, User } from "../entities/User.js";

declare module "express" {
  interface Request {
    /** ingelogde gebruiker uit het access-token: alleen id en rol, niet uit de database */
    user?: User;
    /** de sessie waarmee het access-token is gemaakt (zie SessionService) */
    sessionId?: string;
  }
}

/** zet req.user op basis van de Authorization-header */
@Injectable()
export class CurrentUserMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const token = (req.get("Authorization") || "").replace("Bearer ", "");
    if (token) {
      try {
        // verloopt na een kwartier (exp); een token voor iets anders (bv. het queue-overzicht) telt niet
        const { id, role, scope, sid } = jwt.verify(token, config.get<string>("jwtPrivateKey")) as AccessTokenPayload;
        if (scope === ACCESS_TOKEN_SCOPE) {
          req.user = Object.assign(new User(), { id, role });
          req.sessionId = sid;
        }
      } catch {
        // ongeldig token: niet ingelogd
      }
    }
    next();
  }
}
