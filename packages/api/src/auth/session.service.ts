import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import type { Request, Response } from "express";
import { RefreshToken } from "../entities/RefreshToken.js";
import { User } from "../entities/User.js";
import { secureCookies } from "../common/cookies.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** zonder gebruik verloopt een sessie na een week */
export const SESSION_IDLE_MS = 7 * DAY_MS;
/** en hoe dan ook na dertig dagen: dan opnieuw inloggen */
export const SESSION_MAX_MS = 30 * DAY_MS;

export const SESSION_COOKIE = "refresh_token";
const SESSION_COOKIE_PATH = "/api/auth";

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/**
 * Sessies met een refresh-token in een httpOnly-cookie. Met dat token haalt de
 * site een nieuw (kortlevend) access-token op (POST /api/auth/refresh). In de
 * database staat alleen de hash: wie de database kan lezen, kan er niet mee
 * inloggen. Die hash is ook het sessie-id in het access-token (`sid`), want de
 * cookie gaat alleen naar /api/auth.
 */
@Injectable()
export class SessionService {
  constructor(private readonly em: EntityManager) {}

  /** nieuwe sessie na inloggen; zet de cookie en geeft het sessie-id */
  async start(user: User, res: Response): Promise<string> {
    const em = this.em.fork();
    // oude, verlopen sessies van deze gebruiker opruimen
    await em.nativeDelete(RefreshToken, { user: user.id, expires_at: { $lt: new Date() } });

    const token = crypto.randomBytes(32).toString("base64url");
    const sessionId = hash(token);
    const now = new Date();
    em.create(RefreshToken, {
      token_hash: sessionId,
      user: user.id,
      created_at: now,
      expires_at: new Date(now.getTime() + SESSION_IDLE_MS),
    });
    await em.flush();
    this.setCookie(res, token);
    return sessionId;
  }

  /**
   * De gebruiker (uit de database, dus met zijn huidige rol) en het sessie-id bij
   * de cookie, of null als de sessie niet (meer) bestaat. Elk gebruik verlengt de
   * sessie.
   */
  async resume(req: Request): Promise<{ user: User; sessionId: string } | null> {
    const token: string | undefined = req.cookies?.[SESSION_COOKIE];
    if (!token) return null;

    const em = this.em.fork();
    const session = await em.findOne(RefreshToken, { token_hash: hash(token) }, { populate: ["user"] });
    if (!session) return null;

    const now = Date.now();
    const end = session.created_at.getTime() + SESSION_MAX_MS;
    if (session.expires_at.getTime() <= now || end <= now) {
      await em.remove(session).flush();
      return null;
    }
    session.expires_at = new Date(Math.min(now + SESSION_IDLE_MS, end));
    await em.flush();
    return { user: session.user, sessionId: session.token_hash };
  }

  /** uitloggen: deze sessie weg, cookie weg */
  async end(req: Request, res: Response) {
    const token: string | undefined = req.cookies?.[SESSION_COOKIE];
    if (token) {
      await this.em.fork().nativeDelete(RefreshToken, { token_hash: hash(token) });
    }
    this.clearCookie(res);
  }

  /** alle sessies van de gebruiker beëindigen (bv. na een nieuw wachtwoord), eventueel op één na */
  async endAllFor(user: User, keepSessionId?: string) {
    await this.em.fork().nativeDelete(RefreshToken, {
      user: user.id,
      ...(keepSessionId ? { token_hash: { $ne: keepSessionId } } : {}),
    });
  }

  clearCookie(res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: SESSION_COOKIE_PATH, httpOnly: true, sameSite: "strict", secure: secureCookies() });
  }

  private setCookie(res: Response, token: string) {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "strict",
      secure: secureCookies(),
      path: SESSION_COOKIE_PATH,
      maxAge: SESSION_MAX_MS,
    });
  }
}
