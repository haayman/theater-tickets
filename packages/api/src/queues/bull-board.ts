import { timingSafeEqual } from "node:crypto";
import type { DynamicModule } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { BullBoardModule } from "@bull-board/nestjs";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import config from "config";
import jwt from "jsonwebtoken";
import { QUEUE_NAMES } from "./queue-names.js";

export const BULL_BOARD_ROUTE = "/api/queues";
export const BULL_BOARD_COOKIE = "queues_token";

/** sessie voor het queue-overzicht (zie AuthController: POST /api/auth/queues) */
export function bullBoardToken(user: { id: string; role: string }) {
  return jwt.sign({ id: user.id, role: user.role, scope: "queues" }, config.get<string>("jwtPrivateKey"), {
    expiresIn: "8h",
  });
}

function cookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
}

function geldigeSessie(req: Request): boolean {
  const token = cookie(req, BULL_BOARD_COOKIE);
  if (!token) return false;
  try {
    const data = jwt.verify(token, config.get<string>("jwtPrivateKey")) as { role?: string; scope?: string };
    return data.role === "admin" && data.scope === "queues";
  } catch {
    return false;
  }
}

const gelijk = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function basicAuthGegevens() {
  const user = config.has("bullBoard.user") ? config.get<string>("bullBoard.user") : "";
  const password = config.has("bullBoard.password") ? config.get<string>("bullBoard.password") : "";
  return user && password ? { user, password } : undefined;
}

function geldigeBasicAuth(req: Request, gegevens: { user: string; password: string }): boolean {
  const [type, encoded] = (req.headers.authorization ?? "").split(" ");
  const [u = "", p = ""] = Buffer.from(encoded ?? "", "base64").toString().split(":");
  return type === "Basic" && gelijk(u, gegevens.user) && gelijk(p, gegevens.password);
}

/**
 * Toegang tot het overzicht:
 * - de sessie-cookie van een ingelogde admin (de beheerpagina in de frontend), of
 * - basic auth met BULLBOARD_USER/BULLBOARD_PASSWORD (als die gezet zijn; direct openen)
 */
function toegang() {
  const basic = basicAuthGegevens();
  return (req: Request, res: Response, next: NextFunction) => {
    if (geldigeSessie(req) || (basic && geldigeBasicAuth(req, basic))) {
      return next();
    }
    if (basic) {
      res.set("WWW-Authenticate", 'Basic realm="queues"');
    }
    res.status(401).send("Authentication required");
  };
}

/** overzicht van de queues op /api/queues */
export function bullBoardModules(): DynamicModule[] {
  return [
    BullBoardModule.forRoot({
      route: BULL_BOARD_ROUTE,
      adapter: ExpressAdapter,
      middleware: toegang(),
    }),
    ...QUEUE_NAMES.map((name) => BullBoardModule.forFeature({ name, adapter: BullMQAdapter })),
  ];
}
