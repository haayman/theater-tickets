import { Controller, Header, Query, Sse, type MessageEvent } from "@nestjs/common";
import type { Observable } from "rxjs";
import { SkipThrottle } from "@nestjs/throttler";
import { ChangesService } from "./changes.service.js";

@Controller("api/events")
export class ChangesController {
  constructor(private readonly changes: ChangesService) {}

  /**
   * GET /api/events: de wijzigingen als Server-Sent Events.
   * GET /api/events?reservering=<id>: ook de wijzigingen aan die reservering.
   *
   * `@Sse()` maakt hier een SSE-route van. Nest:
   * - antwoordt met `Content-Type: text/event-stream` en houdt de verbinding open;
   * - abonneert zich op de Observable die deze methode teruggeeft, en schrijft
   *   elke waarde als bericht in het antwoord (zie ChangesService.events);
   * - zegt het abonnement op zodra de browser de verbinding sluit (tab dicht,
   *   andere pagina, `eventSource.close()`), zodat er niets blijft hangen.
   *
   * Geen inlog nodig: er gaan alleen ids over de lijn, en de gegevens zelf haalt
   * de frontend op via de gewone, beveiligde API.
   */
  @Sse()
  // één verbinding die openblijft (en na een onderbreking vanzelf opnieuw verbindt)
  @SkipThrottle()
  // nginx en andere reverse proxies bufferen antwoorden standaard; dan komen de
  // berichten pas aan als de buffer vol is. Deze header zet dat uit.
  @Header("X-Accel-Buffering", "no")
  // de WordPress-plugin (op de site van de organisatie, een ander domein) volgt
  // de beschikbaarheid ook. Veilig voor elke site: zonder cookies (geen
  // Allow-Credentials), en er gaan alleen ids over de lijn. De rest van de API
  // heeft geen CORS.
  @Header("Access-Control-Allow-Origin", "*")
  events(@Query("reservering") reservering?: string): Observable<MessageEvent> {
    return this.changes.events(reservering || undefined);
  }
}
