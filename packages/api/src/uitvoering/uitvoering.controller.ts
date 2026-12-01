import { Controller, Get, Param, Query } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/mysql";
import { QueryOrder } from "@mikro-orm/core";
import { Uitvoering } from "../entities/Uitvoering.js";
import { parseQuery, type QueryParams } from "../common/parse-query.js";

@Controller("api/uitvoering")
export class UitvoeringController {
  constructor(private readonly em: EntityManager) {}

  @Get()
  findAll(@Query() params: QueryParams) {
    const options = parseQuery<Uitvoering>(["voorstelling"], params);
    options.orderBy ??= { aanvang: QueryOrder.ASC };
    return this.em.findAll(Uitvoering, options);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.em.findOneOrFail(Uitvoering, { id: +id });
  }
}
