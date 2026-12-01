import { Injectable, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import config from "config";
import { User } from "../entities/User.js";

declare module "express" {
  interface Request {
    /** ingelogde gebruiker uit het JWT (niet uit de database) */
    user?: User;
  }
}

/** zet req.user op basis van de Authorization-header */
@Injectable()
export class CurrentUserMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const token = (req.get("Authorization") || "").replace("Bearer ", "");
    if (token) {
      try {
        const data = jwt.verify(token, config.get<string>("jwtPrivateKey")) as Partial<User>;
        req.user = Object.assign(new User(), data);
      } catch {
        // ongeldig token: niet ingelogd
      }
    }
    next();
  }
}
