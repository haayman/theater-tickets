import { type FindOptions, QueryOrder } from "@mikro-orm/core";

export interface QueryParams {
  include?: string | string[];
  order?: string | string[];
  limit?: number | string;
  page?: number | string;
}

const toArray = (v: string | string[]) => (Array.isArray(v) ? v : [v]);

/**
 * Vertaal querystring-parameters naar MikroORM find-opties.
 * - include: relaties om te laden (alleen uit `allowed`)
 * - order: kolommen, met `-` ervoor voor aflopend
 * - limit/page: paginering
 */
export function parseQuery<T>(allowed: string[], params: QueryParams): FindOptions<T, any> {
  const findOptions: FindOptions<T, any> = { populate: allowed as any };

  if (params.include) {
    findOptions.populate = toArray(params.include).filter((k) => allowed.includes(k)) as any;
  }

  if (params.order) {
    const orderBy: Record<string, QueryOrder> = {};
    for (const order of toArray(params.order)) {
      const desc = order.match(/^-(.+)$/);
      orderBy[desc ? desc[1] : order] = desc ? QueryOrder.DESC : QueryOrder.ASC;
    }
    findOptions.orderBy = orderBy as any;
  }

  if (params.limit) {
    findOptions.limit = +params.limit;
    findOptions.offset = (+params.page || 0) * findOptions.limit;
  }
  return findOptions;
}

/**
 * parseQuery voor reserveringen: standaard met tickets, en "tickets" betekent
 * alles wat nodig is om de tickets te tonen (prijzen, betalingen).
 */
export function parseReserveringQuery<T>(allowed: string[], params: QueryParams) {
  let include = params.include ? toArray(params.include) : ["tickets"];
  if (include.includes("tickets")) {
    include = [
      ...new Set([
        ...include.filter((i) => i !== "tickets"),
        "uitvoering.voorstelling.prijzen",
        "tickets.prijs",
        "tickets.payment",
        "payments",
      ]),
    ];
  }
  return parseQuery<T>(allowed, { ...params, include });
}
