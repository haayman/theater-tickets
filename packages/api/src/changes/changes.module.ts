import { Global, Module } from "@nestjs/common";
import { ChangesService } from "./changes.service.js";
import { ChangesSubscriber } from "./changes.subscriber.js";
import { ChangesController } from "./changes.controller.js";

/**
 * Laat de frontend weten dat er iets in de database is gewijzigd, zodat die
 * verse gegevens kan ophalen in plaats van elke paar seconden te pollen.
 *
 * Dat gaat met Server-Sent Events (SSE): de browser doet één gewone, langlopende
 * HTTP GET, en de server blijft kleine tekstberichten in het antwoord schrijven
 * zonder het ooit af te sluiten. Anders dan WebSockets werkt het alleen van
 * server naar browser, maar het is gewoon HTTP en komt dus ongewijzigd door de
 * /api-proxy van Nuxt. In de browser is het de ingebouwde klasse `EventSource`,
 * die ook vanzelf opnieuw verbindt als de verbinding wegvalt.
 *
 * De keten, van database naar browser:
 *
 *   1. ChangesSubscriber  haakt in op MikroORM: na elke flush/commit bepaalt hij
 *                         welke uitvoeringen, voorstellingen en reserveringen
 *                         gewijzigd zijn, en geeft die door aan...
 *   2. ChangesService     een kleine berichtenbus in het geheugen (een RxJS
 *                         Subject). Alles wat hier wordt gepubliceerd, gaat naar
 *                         elke open verbinding die het mag zien.
 *   3. ChangesController  GET /api/events: maakt van die bus een SSE-antwoord
 *                         per verbonden browser.
 *
 * Er gaan alleen ids over de lijn ("uitvoering 12 is gewijzigd"); de frontend
 * haalt de gegevens daarna zelf op via de gewone API, met de gewone rechten.
 *
 * Alles draait in één proces (ook de queue-workers). Zouden er ooit meerdere
 * API-processen komen, dan moet de bus via redis (pub/sub) lopen.
 *
 * @Global: andere modules kunnen ChangesService injecteren, bv. om een wijziging
 * te melden die niet via de database loopt.
 */
@Global()
@Module({
  providers: [ChangesService, ChangesSubscriber],
  controllers: [ChangesController],
  exports: [ChangesService],
})
export class ChangesModule {}
