import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { EntityManager } from "@mikro-orm/mysql";
import { wrap } from "@mikro-orm/core";
import { Voorstelling } from "../entities/Voorstelling.js";
import { Reservering } from "../entities/Reservering.js";
import { Ticket } from "../entities/Ticket.js";
import { VoorstellingDto } from "../dto/voorstelling.dto.js";
import { Auth } from "../auth/roles.guard.js";
import { fail } from "../common/exceptions.filter.js";
import type { JobQueue } from "../queues/queue-names.js";

@Controller("api/voorstelling")
export class VoorstellingController {
  constructor(
    private readonly em: EntityManager,
    @InjectQueue("verwerkWachtlijst") private readonly verwerkWachtlijst: JobQueue,
  ) {}

  /** actieve voorstellingen; met ?all=1 ook de niet-actieve */
  @Get()
  findAll(@Query("all") all?: string) {
    return this.em.findAll(Voorstelling, {
      populate: ["uitvoeringen", "prijzen"],
      filters: all ? false : { active: true },
    });
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const voorstelling = await this.em.findOne(
      Voorstelling,
      { id: +id },
      { populate: ["uitvoeringen", "prijzen"], filters: false },
    );
    if (!voorstelling) {
      fail(404, "niet gevonden");
    }
    return voorstelling;
  }

  @Post()
  @HttpCode(200)
  @Auth("admin")
  async create(@Body() body: VoorstellingDto) {
    try {
      const voorstelling = this.em.create(Voorstelling, body as any);
      await this.em.persist(voorstelling).flush();
      return voorstelling;
    } catch (e) {
      fail(400, (e as Error).message);
    }
  }

  @Put(":id")
  @Auth("admin")
  async update(@Param("id") id: string, @Body() body: VoorstellingDto) {
    const voorstelling = await this.em.findOne(
      Voorstelling,
      { id: +id },
      { populate: ["prijzen", "uitvoeringen"], filters: false },
    );
    if (!voorstelling) {
      fail(404, `not found: ${id}`);
    }

    await this.checkVerwijderbaar(voorstelling, body);

    // bestaande prijzen/uitvoeringen worden op id bijgewerkt, nieuwe aangemaakt
    // en ontbrekende verwijderd (orphanRemoval)
    wrap(voorstelling).assign(body, { updateNestedEntities: true, updateByPrimaryKey: true });
    await this.em.flush();

    // er kunnen plaatsen bij gekomen zijn
    for (const uitvoering of voorstelling.uitvoeringen) {
      await this.verwerkWachtlijst.add("verwerkWachtlijst", uitvoering.id);
    }
    return voorstelling;
  }

  /**
   * Een uitvoering met reserveringen of een prijs met tickets mag niet uit het
   * bewerkformulier verdwijnen: reserveringen zouden zonder mail of refund
   * meeverwijderd worden, en tickets naar een niet-bestaande prijs wijzen.
   */
  private async checkVerwijderbaar(voorstelling: Voorstelling, body: VoorstellingDto) {
    const verwijderd = <T extends { id: number }>(huidig: T[], nieuw?: { id?: number }[]) => {
      if (!Array.isArray(nieuw)) return []; // niet meegestuurd: blijft ongewijzigd
      const ids = new Set(nieuw.map((item) => item.id).filter(Boolean));
      return huidig.filter((item) => !ids.has(item.id));
    };

    const fouten: string[] = [];
    for (const uitvoering of verwijderd(voorstelling.uitvoeringen.getItems(), body.uitvoeringen)) {
      const aantal = await this.em.count(Reservering, { uitvoering });
      if (aantal) {
        fouten.push(
          `Uitvoering ${uitvoering.toString().trim()} heeft nog ${aantal} reservering${aantal == 1 ? "" : "en"}`,
        );
      }
    }
    for (const prijs of verwijderd(voorstelling.prijzen.getItems(), body.prijzen)) {
      // ook geannuleerde/verkochte tickets verwijzen naar de prijs
      const aantal = await this.em.count(Ticket, { prijs }, { filters: false });
      if (aantal) {
        fouten.push(
          `Prijs ${prijs.description} wordt nog gebruikt door ${aantal} ticket${aantal == 1 ? "" : "s"}`,
        );
      }
    }
    if (fouten.length) {
      fail(400, fouten.join("\n"));
    }
  }

  /** alleen zonder reserveringen (ook niet op de wachtlijst) */
  @Delete(":id")
  @Auth("admin")
  async remove(@Param("id") id: string) {
    // niet-actieve voorstellingen kunnen ook verwijderd worden
    const voorstelling = await this.em.findOne(Voorstelling, { id: +id }, { filters: false });
    if (!voorstelling) {
      fail(404, "niet gevonden");
    }

    // met reserveringen niet: die zouden zonder mail of refund verdwijnen
    const aantal = await this.em.count(Reservering, { uitvoering: { voorstelling } });
    if (aantal) {
      fail(400, `${voorstelling.title} heeft nog ${aantal} reservering${aantal == 1 ? "" : "en"}`);
    }

    await this.em.remove(voorstelling).flush();
    await this.em.getConnection().execute("delete from logs where reservering_id IS NULL");

    return { status: "OK" };
  }
}
