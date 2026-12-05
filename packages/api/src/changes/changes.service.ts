import { Injectable, type MessageEvent } from "@nestjs/common";
import { filter, interval, map, merge, startWith, Subject, type Observable } from "rxjs";

/**
 * Een wijziging die de frontend moet weten. Alleen ids: de frontend haalt zelf
 * op wat hij nodig heeft (met de gewone rechten). De types zijn de namen van
 * de entiteiten.
 */
export type Change =
  | { type: "uitvoering"; id: number }
  | { type: "voorstelling"; id: number }
  | { type: "reservering"; id: string };

/**
 * Elke 25 s een ping. Proxies (nginx, de Nuxt-proxy, een load balancer) sluiten
 * een verbinding waar lang niets over gaat; de ping houdt hem in leven.
 */
export const PING_INTERVAL = 25_000;

/**
 * De berichtenbus tussen de database (ChangesSubscriber) en de open
 * verbindingen (ChangesController).
 *
 * Over RxJS, voor wie het niet kent:
 * - Een `Observable` is een stroom waarden in de tijd. Pas als iemand zich
 *   abonneert (`subscribe`) gaat hij lopen; bij `unsubscribe` stopt hij.
 * - Een `Subject` is een Observable waar je zelf waarden in stopt met `next()`.
 *   Iedereen die op dat moment geabonneerd is, krijgt de waarde; wie later
 *   komt, mist hem (er wordt niets bewaard).
 * - `pipe(...)` bewerkt een stroom met operators, zoals `filter` (alleen
 *   sommige waarden doorlaten) en `map` (elke waarde omzetten).
 */
@Injectable()
export class ChangesService {
  /** één bus voor de hele app; elke verbinding abonneert zich erop */
  private readonly changes$ = new Subject<Change>();

  /** meld wijzigingen aan iedereen die op dit moment luistert */
  publish(changes: Iterable<Change>) {
    for (const change of changes) {
      this.changes$.next(change);
    }
  }

  /**
   * De wijzigingen die één verbinding mag zien.
   *
   * Uitvoeringen en voorstellingen voor iedereen: die ids staan toch al in de
   * openbare pagina's. Een reservering-id is echter de toegangssleutel tot die
   * reservering (/reserveren/<id> werkt zonder inloggen); die gaat dus alleen
   * naar wie de reservering al volgt, d.w.z. het id al kent.
   */
  stream(reservering?: string): Observable<Change> {
    return this.changes$.pipe(
      filter((change) => change.type !== "reservering" || (!!reservering && change.id === reservering)),
    );
  }

  /**
   * De stroom voor één verbinding, als SSE-berichten.
   *
   * Nest schrijft elk `MessageEvent` als tekst in het HTTP-antwoord:
   *
   *     event: uitvoering
   *     data: {"type":"uitvoering","id":12}
   *     (lege regel = einde van het bericht)
   *
   * In de browser vang je dat op met
   * `eventSource.addEventListener("uitvoering", (event) => JSON.parse(event.data))`.
   *
   * Samengevoegd (`merge`) met de pings, en altijd beginnend (`startWith`) met
   * "connected": Nest stuurt de HTTP-headers pas mee met het eerste bericht.
   * Zonder dat bericht zou de browser pas na de eerste ping (25 s) weten dat
   * hij verbonden is. Na een herverbinding is "connected" voor de frontend ook
   * het teken om alles opnieuw op te halen: tijdens de onderbreking kan hij
   * wijzigingen gemist hebben.
   */
  events(reservering?: string): Observable<MessageEvent> {
    return merge(
      this.stream(reservering).pipe(map((change): MessageEvent => ({ type: change.type, data: change }))),
      interval(PING_INTERVAL).pipe(map((): MessageEvent => ({ type: "ping", data: "" }))),
    ).pipe(startWith<MessageEvent>({ type: "connected", data: "" }));
  }
}
