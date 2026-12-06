import { Body, Controller, Get, HttpCode, HttpException, Post, Req, Res } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import type { Request, Response } from "express";
import zxcvbn from "zxcvbn";
import { User } from "../entities/User.js";
import { CheckPasswordDto, LoginDto } from "../dto/auth.dto.js";
import { Auth, CurrentUser } from "./roles.guard.js";
import { SessionService } from "./session.service.js";
import { BULL_BOARD_COOKIE, BULL_BOARD_ROUTE, bullBoardToken } from "../queues/bull-board.js";
import { secureCookies } from "../common/cookies.js";
import { LoginLimit, PasswordCheckLimit } from "../rate-limit/rate-limit.js";

@Controller("api/auth")
export class AuthController {
  constructor(
    private readonly em: EntityManager,
    private readonly sessions: SessionService,
  ) {}

  /**
   * Inloggen: een kortlevend access-token (voor de Authorization-header) en een
   * sessie-cookie om dat token te verversen (POST /api/auth/refresh).
   */
  @Post()
  @HttpCode(200)
  @LoginLimit()
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    const user = await this.em.findOne(User, { username: body.username });
    if (!user || !(await user.checkPassword(body.password))) {
      throw new HttpException({ message: "Onbekende gebruiker of wachtwoord" }, 401);
    }
    if (user.needsRehash()) {
      // hash met te weinig rondes (van vroeger): opnieuw, nu het wachtwoord bekend is
      user.password = body.password;
      await this.em.flush();
    }
    const sessionId = await this.sessions.start(user, res);
    return { token: user.getAuthToken(sessionId), user };
  }

  /** nieuw access-token met de sessie-cookie; 401 als de sessie verlopen is */
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const session = await this.sessions.resume(req);
    if (!session) {
      this.sessions.clearCookie(res);
      throw new HttpException({ message: "Sessie verlopen, log opnieuw in" }, 401);
    }
    return { token: session.user.getAuthToken(session.sessionId), user: session.user };
  }

  @Post("logout")
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(req, res);
    return { loggedIn: false };
  }

  /** wie ben ik (met het access-token) */
  @Get("me")
  async me(@CurrentUser() me: User | undefined) {
    const user = me ? await this.em.findOne(User, { id: me.id }) : null;
    return { loggedIn: !!user, user };
  }

  @Post("checkPassword")
  @HttpCode(200)
  @PasswordCheckLimit()
  checkPassword(@Body() body: CheckPasswordDto) {
    return zxcvbn(body.password, body.userInputs);
  }

  /**
   * Sessie voor het queue-overzicht: de browser stuurt bij het laden van
   * /api/queues (in een iframe) geen Authorization-header mee, daarom een
   * kortlevende cookie die alleen voor dat pad geldt.
   */
  @Post("queues")
  @HttpCode(200)
  @Auth("admin")
  queuesSessie(@CurrentUser() user: User, @Res({ passthrough: true }) res: Response) {
    res.cookie(BULL_BOARD_COOKIE, bullBoardToken(user), {
      httpOnly: true,
      sameSite: "strict",
      secure: secureCookies(),
      path: BULL_BOARD_ROUTE,
      maxAge: 8 * 60 * 60 * 1000,
    });
    return { url: BULL_BOARD_ROUTE };
  }
}
