import { Body, Controller, Get, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import type { Request } from "express";
import jwt from "jsonwebtoken";
import config from "config";
import zxcvbn from "zxcvbn";
import { User } from "../entities/User.js";

@Controller("api/auth")
export class AuthController {
  constructor(private readonly em: EntityManager) {}

  /** inloggen: geeft een JWT terug */
  @Post()
  @HttpCode(200)
  async login(@Body() body: { username: string; password: string }) {
    const user = await this.em.findOne(User, { username: body.username });
    if (!user || !(await user.checkPassword(body.password))) {
      throw new HttpException({ message: "Onbekende gebruiker of wachtwoord" }, 401);
    }
    return { token: user.getAuthToken() };
  }

  /** wie ben ik; ververst het token */
  @Get("me")
  async me(@Req() req: Request) {
    let user: User | null = null;
    let error: string | null = null;
    let token = (req.header("Authorization") || "").replace("Bearer ", "") || null;

    if (token) {
      try {
        const data = jwt.verify(token, config.get<string>("jwtPrivateKey")) as {
          id: string;
          timestamp: string;
        };
        user = await this.em.findOneOrFail(User, { id: data.id });
        if (user.tokenExpired(data.timestamp)) {
          user = token = null;
          error = "token expired";
        } else {
          token = user.getAuthToken();
        }
      } catch (e) {
        user = null;
        error = (e as Error).message;
        token = null;
      }
    }

    return { error, loggedIn: !!user, user, token };
  }

  @Post("checkPassword")
  @HttpCode(200)
  checkPassword(@Body() body: { password: string; userInputs?: string[] }) {
    return zxcvbn(body.password, body.userInputs);
  }
}
