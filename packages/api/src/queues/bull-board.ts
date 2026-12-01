import { timingSafeEqual } from "node:crypto";
import type { DynamicModule } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { BullBoardModule } from "@bull-board/nestjs";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import config from "config";
import { QUEUE_NAMES } from "./queue-names.js";

export const BULL_BOARD_ROUTE = "/api/queues";

const gelijk = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** basic auth: de browser vraagt zelf om naam en wachtwoord */
function basicAuth(user: string, password: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const [type, encoded] = (req.headers.authorization ?? "").split(" ");
    const [u = "", p = ""] = Buffer.from(encoded ?? "", "base64").toString().split(":");
    if (type === "Basic" && gelijk(u, user) && gelijk(p, password)) {
      return next();
    }
    res.set("WWW-Authenticate", 'Basic realm="queues"').status(401).send("Authentication required");
  };
}

/**
 * Overzicht van de queues op /api/queues, alleen als bullBoard.user en
 * bullBoard.password zijn ingesteld (BULLBOARD_USER / BULLBOARD_PASSWORD).
 */
export function bullBoardModules(): DynamicModule[] {
  const user = config.has("bullBoard.user") ? config.get<string>("bullBoard.user") : "";
  const password = config.has("bullBoard.password") ? config.get<string>("bullBoard.password") : "";
  if (!user || !password) {
    return [];
  }
  return [
    BullBoardModule.forRoot({
      route: BULL_BOARD_ROUTE,
      adapter: ExpressAdapter,
      middleware: basicAuth(user, password),
    }),
    ...QUEUE_NAMES.map((name) => BullBoardModule.forFeature({ name, adapter: BullMQAdapter })),
  ];
}
