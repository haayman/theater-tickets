import { Controller, Get, Query } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import { LoadStrategy } from "@mikro-orm/core";
import { Log } from "../entities/Log.js";
import { Auth } from "../auth/roles.guard.js";
import { parseQuery, type QueryParams } from "../common/parse-query.js";

@Controller("api/log")
export class LogController {
  constructor(private readonly em: EntityManager) {}

  /** nieuwste eerst */
  @Get()
  @Auth()
  findAll(@Query() params: QueryParams) {
    const options = parseQuery<Log>(["reservering"], { ...params, order: "-created_at" });
    options.strategy = LoadStrategy.JOINED;
    return this.em.findAll(Log, options);
  }
}
