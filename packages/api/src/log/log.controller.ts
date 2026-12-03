import { Controller, Get, Query } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import { LoadStrategy, type FilterQuery } from "@mikro-orm/core";
import { Log } from "../entities/Log.js";
import { Auth } from "../auth/roles.guard.js";
import { parseQuery, type QueryParams } from "../common/parse-query.js";

/** tekst letterlijk zoeken in LIKE: % en _ zijn dan gewone tekens */
const escapeLike = (tekst: string) => tekst.replace(/[\\%_]/g, "\\$&");

@Controller("api/log")
export class LogController {
  constructor(private readonly em: EntityManager) {}

  /**
   * Nieuwste eerst. `zoek` zoekt in alle regels (niet alleen de pagina) op
   * bericht, naam of e-mail van de reservering.
   */
  @Get()
  @Auth()
  findAll(@Query() params: QueryParams & { zoek?: string }) {
    const options = parseQuery<Log>(["reservering"], { ...params, order: "-created_at" });
    options.strategy = LoadStrategy.JOINED;

    const zoek = typeof params.zoek === "string" ? params.zoek.trim() : "";
    if (!zoek) return this.em.findAll(Log, options);

    const like = { $like: `%${escapeLike(zoek)}%` };
    const where: FilterQuery<Log> = {
      $or: [{ message: like }, { reservering: { naam: like } }, { reservering: { email: like } }],
    };
    return this.em.find(Log, where, options);
  }
}
