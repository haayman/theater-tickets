import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { EntityManager } from "@mikro-orm/mysql";
import { QueryOrder, wrap } from "@mikro-orm/core";
import { User } from "../entities/User.js";
import { Auth, CurrentUser } from "../auth/roles.guard.js";
import { fail } from "../common/exceptions.filter.js";
import { MailService } from "../mail/mail.service.js";
import { generatePassword, isStrongPassword } from "../helpers/password.js";
import { CreateUserDto, ForgottenDto, UpdateUserDto } from "../dto/user.dto.js";
import { SessionService } from "../auth/session.service.js";
import { MailLimit } from "../rate-limit/rate-limit.js";

@Controller("api/user")
export class UsersController {
  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Auth("admin")
  findAll() {
    return this.em.findAll(User, { orderBy: { username: QueryOrder.ASC } });
  }

  @Post()
  @HttpCode(200)
  @Auth("admin")
  async create(@Body() body: CreateUserDto) {
    const existing = await this.em.findOne(User, { username: body.username });
    if (existing) {
      fail(400, `Gebruiker ${existing.username} al geregistreerd`);
    }
    let user: User;
    try {
      // een onbekend wachtwoord tot de gebruiker er zelf een instelt via de mail
      user = this.em.create(User, { ...body, password: generatePassword() } as User);
      await this.em.persist(user).flush();
    } catch (e) {
      // ontbrekende verplichte velden e.d.
      fail(400, (e as Error).message);
    }
    await this.mail.send("welkom", { email: user.email, naam: user.name }, "Je account voor de kaartverkoop", {
      user,
    });
    return user;
  }

  @Put(":id")
  async update(
    @Param("id") id: string,
    @Query("token") token: string | undefined,
    @CurrentUser() me: User | undefined,
    @Body() body: UpdateUserDto,
    @Req() req: Request,
  ) {
    const user = await this.findOrFail(id);
    if (!me) {
      this.checkResetToken(user, token);
    }
    if (!me?.isAdministrator()) {
      // alleen een admin mag rollen toekennen (ook niet via de wachtwoord-vergeten-link)
      delete body.role;
    }
    if (body.password && me && me.id !== user.id) {
      // ook een beheerder niet: die stuurt de gebruiker de link om het zelf te doen
      fail(403, "Alleen de gebruiker zelf kan het wachtwoord wijzigen");
    }
    if (body.password && !isStrongPassword(body.password, [user.name, user.email, user.username])) {
      fail(400, "Wachtwoord is niet sterk genoeg");
    }
    wrap(user).assign(body);
    await this.em.flush();
    if (body.password) {
      // wie het wachtwoord kende, is nu overal uitgelogd; de gebruiker zelf hier niet
      await this.sessions.endAllFor(user, me?.id === user.id ? req.sessionId : undefined);
    }
    return user;
  }

  @Get(":id")
  async findOne(
    @Param("id") id: string,
    @Query("token") token: string | undefined,
    @CurrentUser() me: User | undefined,
  ) {
    const user = await this.em.findOne(User, { id });
    if (!user) {
      fail(404, "niet gevonden");
    }
    if (!me) {
      // niet ingelogd: alleen met het token uit de welkomst- of wachtwoord-vergeten-mail
      this.checkResetToken(user, token);
      me = user;
    }
    if (!(me.isAdministrator() || me.id === id)) {
      fail(403, "Access denied");
    }
    return user;
  }

  @Delete(":id")
  @Auth("admin")
  async remove(@Param("id") id: string) {
    const user = await this.em.findOne(User, { id });
    if (!user) {
      fail(404, "niet gevonden");
    }
    await this.em.remove(user).flush();
    return { status: "OK" };
  }

  /**
   * Wachtwoord vergeten: mail met een link om het wachtwoord te wijzigen. Ook bij
   * een onbekende gebruikersnaam hetzelfde antwoord: anders is uit te zoeken welke
   * gebruikersnamen bestaan.
   */
  @Post("forgotten")
  @HttpCode(200)
  @MailLimit()
  async forgotten(@Body() { username }: ForgottenDto) {
    const user = await this.em.findOne(User, { username });
    if (!user) {
      return "mail verstuurd";
    }
    await this.mail.send("password_forgotten", { email: user.email, naam: user.name }, "Wachtwoord vergeten", {
      user,
    });
    return "mail verstuurd";
  }

  private async findOrFail(id: string) {
    const user = await this.em.findOne(User, { id });
    if (!user) {
      fail(404, `not found: ${id}`);
    }
    return user;
  }

  private checkResetToken(user: User, token: string | undefined) {
    if (!user.checkResetToken(token)) {
      fail(403, "Deze link is verlopen of ongeldig. Vraag een nieuwe aan via 'Wachtwoord vergeten'.");
    }
  }
}
