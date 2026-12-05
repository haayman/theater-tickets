import { Injectable, type OnModuleInit } from "@nestjs/common";
import {
  EntityManager,
  wrap,
  type ChangeSet,
  type EventSubscriber,
  type FlushEventArgs,
  type TransactionEventArgs,
} from "@mikro-orm/mysql";
import { Payment, Prijs, Reservering, Ticket, Uitvoering, Voorstelling } from "../entities/index.js";
import { ChangesService, type Change } from "./changes.service.js";

/** gevonden wijzigingen, per "type:id" (zo telt elke wijziging maar één keer) */
type Changes = Map<string, Change>;

/** de oude waarde van een ManyToOne in een changeset: de primary key, of een object met een id */
function previousUitvoering(original: unknown): number | undefined {
  if (typeof original === "number") return original;
  if (original && typeof original === "object" && "id" in original) return Number(original.id);
  return undefined;
}

/**
 * Bepaalt na elke flush welke uitvoeringen, voorstellingen en reserveringen
 * gewijzigd zijn, en meldt die aan ChangesService.
 *
 * Hoe MikroORM werkt: entiteiten wijzig je in het geheugen; pas bij `flush()`
 * gaan de INSERT/UPDATE/DELETE-statements naar de database. Per gewijzigde
 * entiteit is er dan een "changeset" (wat is er veranderd, en wat was de oude
 * waarde). Een EventSubscriber krijgt seintjes rond die flush en rond
 * transacties; deze klasse gebruikt er drie: afterFlush, afterTransactionCommit
 * en afterTransactionRollback.
 *
 * Melden gebeurt pas na de commit. Zou de frontend eerder een seintje krijgen,
 * dan kan hij de gegevens ophalen voordat ze zichtbaar zijn (en dan ziet hij de
 * oude). Bij een rollback wordt niets gemeld. Daarom:
 * - flush buiten een transactie: MikroORM zet er zelf een transactie omheen en
 *   commit meteen, dus melden we direct;
 * - flush binnen een transactie (em.begin(), inTransaction): onthouden per
 *   transactie, en melden bij de commit (of weggooien bij de rollback).
 *
 * Triggers: die wijzigen alleen de tellers van uitvoeringen (gereserveerd,
 * wachtlijst, te koop, vrije plaatsen), als gevolg van een wijziging aan een
 * ticket of reservering. Zo'n wijziging loopt via MikroORM, dus de subscriber
 * meldt de bijbehorende uitvoering; wat de trigger daarna doet, is daarmee
 * gedekt. Wijzigingen met ruwe SQL ziet de subscriber niet (alleen het
 * opruimen van logregels gebeurt zo).
 *
 * Een geneste transactie (savepoint) meldt bij haar eigen commit; de code nest
 * geen transacties, dus dat komt nu niet voor.
 */
@Injectable()
export class ChangesSubscriber implements EventSubscriber, OnModuleInit {
  /**
   * Per lopende transactie: wat er tot nu toe gewijzigd is. Een WeakMap, zodat
   * een transactie die nooit commit of rollbackt geen geheugen vasthoudt.
   */
  private readonly pending = new WeakMap<object, Changes>();

  constructor(
    private readonly em: EntityManager,
    private readonly changes: ChangesService,
  ) {}

  /** bij het opstarten aanmelden bij MikroORM; forks van de EntityManager delen deze aanmelding */
  onModuleInit() {
    this.em.getEventManager().registerSubscriber(this);
  }

  /**
   * Na elke flush: wat is er gewijzigd? Direct melden, of bewaren tot de commit.
   *
   * MikroORM geeft de Unit of Work mee (`uow`): het deel dat bijhoudt welke
   * entiteiten nieuw, gewijzigd of verwijderd zijn, en dat ze bij de flush
   * wegschrijft. Zijn changesets zeggen wat er in deze flush veranderd is.
   */
  async afterFlush({ em, uow: unitOfWork }: FlushEventArgs) {
    const found = await this.collect(em as EntityManager, unitOfWork.getChangeSets());
    if (!found.size) return;

    const transaction = em.getTransactionContext();
    if (!transaction) {
      this.changes.publish(found.values());
      return;
    }
    const pending = this.pending.get(transaction) ?? new Map();
    for (const [key, change] of found) pending.set(key, change);
    this.pending.set(transaction, pending);
  }

  /** transactie gecommit: nu pas melden wat er in die transactie gewijzigd is */
  afterTransactionCommit({ transaction }: TransactionEventArgs) {
    if (!transaction) return;
    const pending = this.pending.get(transaction);
    this.pending.delete(transaction);
    if (pending) this.changes.publish(pending.values());
  }

  /** transactie teruggedraaid: er is niets gewijzigd, dus niets melden */
  afterTransactionRollback({ transaction }: TransactionEventArgs) {
    if (transaction) this.pending.delete(transaction);
  }

  /**
   * Vertaalt de changesets van één flush naar wijzigingen voor de frontend:
   * - reservering, ticket of betaling → die reservering + haar uitvoering
   *   (de vrije plaatsen kunnen veranderd zijn);
   * - uitvoering → die uitvoering + haar voorstelling;
   * - voorstelling of prijs → die voorstelling.
   */
  private async collect(em: EntityManager, changeSets: ChangeSet<any>[]): Promise<Changes> {
    const found: Changes = new Map();
    const add = (change: Change) => found.set(`${change.type}:${change.id}`, change);
    /** reserveringen waarvan de uitvoering niet geladen is: die zoeken we hieronder op */
    const lookup = new Set<string>();

    const addReservering = (reservering: Reservering | undefined) => {
      if (!reservering?.id) return;
      add({ type: "reservering", id: reservering.id });
      // bij een ticket is de reservering soms alleen een referentie (alleen het id)
      const uitvoering = wrap(reservering).isInitialized() ? reservering.uitvoering?.id : undefined;
      if (uitvoering) add({ type: "uitvoering", id: uitvoering });
      else lookup.add(reservering.id);
    };

    for (const { entity, originalEntity } of changeSets) {
      if (entity instanceof Reservering) {
        addReservering(entity);
        // naar een andere uitvoering verhuisd: de trigger herberekent ook de oude
        const previous = previousUitvoering(originalEntity?.uitvoering);
        if (previous) add({ type: "uitvoering", id: previous });
      } else if (entity instanceof Ticket || entity instanceof Payment) {
        addReservering(entity.reservering);
      } else if (entity instanceof Uitvoering) {
        add({ type: "uitvoering", id: entity.id });
        if (entity.voorstelling?.id) add({ type: "voorstelling", id: entity.voorstelling.id });
      } else if (entity instanceof Voorstelling) {
        add({ type: "voorstelling", id: entity.id });
      } else if (entity instanceof Prijs && entity.voorstelling?.id) {
        add({ type: "voorstelling", id: entity.voorstelling.id });
      }
    }

    if (lookup.size) {
      // binnen dezelfde transactie, zodat ook nog niet gecommitte rijen meetellen
      const ids = [...lookup];
      const rows = await em
        .getConnection()
        .execute<{ uitvoering_id: number }[]>(
          `select distinct uitvoering_id from reserveringen where id in (${ids.map(() => "?").join(",")})`,
          ids,
          "all",
          em.getTransactionContext(),
        );
      for (const { uitvoering_id } of rows) add({ type: "uitvoering", id: uitvoering_id });
    }
    return found;
  }
}
