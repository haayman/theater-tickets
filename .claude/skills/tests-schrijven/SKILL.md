---
name: tests-schrijven
description: Hoe in deze repo (theater-tickets) tests worden geschreven en gedraaid, voor de API (packages/api, Vitest + wegwerp-MySQL/redis in Docker) en de frontend (packages/client, Vitest + @vue/test-utils). Gebruik bij het schrijven, uitbreiden of repareren van tests, bij een bugfix (regressietest), bij toegankelijkheid (axe-core), en voordat een wijziging wordt opgeleverd.
---

# Tests schrijven in theater-tickets

Gebaseerd op `docs/testing.md` van fietsersbond-deventer/issues-kaart, toegespitst
op deze monorepo. Node-versie uit `.nvmrc` (pnpm draait scripts er automatisch mee
via `devEngines.runtime` in `package.json`).

## Commando's

```sh
# API (start zelf een wegwerp-MySQL + redis in Docker, op tmpfs)
cd packages/api && pnpm test                      # alle tests
cd packages/api && pnpm test test/mail.test.ts    # één suite
TEST_DB_KEEP=1 pnpm test                          # containers laten draaien (debuggen)

# frontend
cd packages/client && pnpm test                   # alle tests (eenmalig)
cd packages/client && pnpm test:watch             # herhalen bij wijzigingen
cd packages/client && pnpm test:coverage          # met dekkingscontrole
cd packages/client && pnpm lint && pnpm typecheck

# build van API en site
pnpm build
```

Docker draait in deze omgeving soms alleen via `sg docker -c '<commando>'`
(de shell is gestart vóór de groepswijziging).

## Werkwijze

- Test **waarneembaar gedrag**: geslaagde acties, foutafhandeling en randgevallen;
  niet de implementatie.
- Breid bij voorkeur een **bestaande suite** uit.
- **Bugfix**: schrijf eerst een regressietest, controleer dat die **om de juiste
  reden faalt**, maak dan de kleinste oplossing en behoud de test. Bewijs bij een
  test die iets "voorkomt" (locks, idempotentie) dat hij zonder de fix faalt.
- Draai na een wijziging de relevante suite en daarna alles. Verwijder nooit
  falende tests of zet ze op `skip` om groen te worden.
- Controleer vóór oplevering ook lint, typecheck en build.

## Leesbaarheid

Een test moet zonder hulp te begrijpen zijn: wat wordt getest, met welke gegevens,
en waarom is de verwachte uitkomst juist.

- **Eén gedraging per test**; de naam beschrijft dat gedrag in gewone taal
  ("een herhaalde webhook doet niets meer").
- **Geen voorwaarden in verwachtingen** (`expect(x).toBe(a ? b : c)`): maak twee tests.
- **Geen onverklaarde getallen**: bereken leesbaar of zet de berekening in commentaar
  (`// 2 tickets × €10`).
- **`it.each` met benoemde kolommen** (`{ saldo: 0, status: "betaald" }`), met de
  regel in één zin erboven.
- **Lees uitkomsten als betekenis**: liever de onderwerpen van verstuurde mails of de
  opgeslagen status dan het aantal mock-aanroepen.
- **Benoemde hulpfuncties** voor herhaalde stappen (`betaaldeReservering()`), met een
  korte docstring als de naam niet alles zegt.
- **`describe` per onderwerp**, niet per moment in de geschiedenis van de code.
- **Leg nep-implementaties uit**: wat is echt, wat is nep, welke vaste waarden.
- **Herhaal geen tests van een lager niveau**: een component test dat het de juiste
  waarden doorgeeft; de berekening zelf hoort in de test van de util of het model.

## API (packages/api)

Vitest + `unplugin-swc` (decorator-metadata voor NestJS/MikroORM). `scripts/test.sh`
start `docker-compose.test.yml` (MySQL 8 + redis op tmpfs, poorten 33307/36380),
en `test/global-setup.ts` bouwt het schema op met de migraties uit
`database/migrations`. De runner zelf test `test/migrations.test.ts` (eigen database).

- **`createTestApp()`** (`test/testApp.ts`) is de enige plek die weet hoe de app
  opstart; tests gebruiken alleen `{ http, em, queues, get, close }`.
  - `request(app.http)` voor HTTP, `app.em.fork()` voor data klaarzetten/controleren,
    `app.get(Klasse)` voor een provider (bv. een processor).
  - Altijd `await app.close()` in `afterAll`.
- **Queues**: standaard nep-queues (`test/fakeQueues.ts`) die jobs direct uitvoeren
  met de echte processors. Controleer met `app.queues.jobsFor("naam")` en
  `app.queues.failed()`. Met `app.queues.handmatig()` + `await app.queues.drain()` test je
  de toestand vlak na een request. `createTestApp({ echteQueues: true })` gebruikt
  echte BullMQ-workers (zie `test/echte-queues.test.ts`); wacht dan met een
  `waitFor`-lus.
- **Mollie**: nep-client in het geheugen (`test/mollie/MockMollieClient.ts`).
  `mockPayment("paid" | "open" | "expired")` bepaalt de status van de eerstvolgende
  betaling (bij aanmaken "open", daarna de opgegeven status); zonder mockPayment
  faalt het aanmaken. Refunds staan in `refundRequests`. De vertaling naar de echte
  SDK test `test/mollie-sdk.test.ts` met een vervangen `fetch`.
- **Mail**: nodemailer is vervangen door `nodemailer-mock`
  (`nodemailerMock.mock.getSentMail()`); mails lopen via de queue `mail`.
- **Reserveringen**: `test/reservering/initialize.ts` (`beforeAllReserveringen`,
  `beforeEachReserveringen`) ruimt op. Verwijder **eerst tickets, dan
  reserveringen**: bij `ON DELETE CASCADE` vuren de MySQL-triggers niet.
  `createVoorstelling(em)` en `createReservering(request(app), data, status)` voor
  testdata.
- Inloggen: `getAuthToken("admin" | "speler" | "kassa")`.
- Testdata alleen in de wegwerpdatabase; nooit dev- of productiedata.

## Frontend (packages/client)

Vitest met `@vitejs/plugin-vue`, standaard in Node. Componenttests beginnen met
`// @vitest-environment jsdom`. Tests staan in `packages/client/tests/`.

- `~`/`@` → `app/`, `~~` → `packages/client/`. `#imports` en `#components` wijzen
  naar `tests/helpers/nuxt.ts`: kleine adapters zodat tests zonder volledige Nuxt-app
  draaien. Nuxt-auto-imports (`ref`, `computed`, `useAPI`, `useRouter`, …) zet
  `tests/helpers/vue.ts` (`nuxtGlobals()`) als globals; vervang per suite wat nep moet
  zijn (bv. `useAPI` met vaste antwoorden).
- Vuetify-componenten worden in componenttests vervangen door eenvoudige stubs uit
  `tests/helpers/ui.ts` (een tekstveld is een `<input>`, een knop een `<button>`).
  Gebruik echte Vuetify alleen als de test over Vuetify-gedrag gaat.
- Modellen (`app/models`) en utils (`app/utils`) test je direct, zonder DOM.
- Netwerk: nooit echte API-aanroepen; vervang `useAPI()`/`$fetch` aan de rand.
- Wijzigingen van de server (`useServerChanges`, Server-Sent Events): `nuxtGlobals()`
  zet een nep-`EventSource` (`tests/helpers/eventSource.ts`). Stuur een melding met
  `nuxt.serverEvents.send({ type: "uitvoering", id: 11 })`, simuleer een onderbreking
  met `nuxt.serverEvents.reconnect()`; `nuxt.serverEvents.open` zijn de open verbindingen.
- `v-html` alleen met `SanitizedHTML` (`app/types/SanitizedHTML.ts`, via
  `SanitizedHTML.from()`); `vue/no-v-html` staat op error en wordt per plek
  uitgezet met `-- SanitizedHTML`. Test bij een nieuwe plek in `tests/html.test.ts`
  dat schadelijke HTML wordt opgeschoond.
- Ruim op: `wrapper.unmount()`, `vi.unstubAllGlobals()`, `vi.useRealTimers()`,
  `localStorage.clear()`.
- `tests/tsconfig.json` geeft de tests de Vitest-globals (`describe`, `it`, `expect`,
  `vi`) en de aliassen van de app; `pnpm typecheck` controleert de tests ook. Cast
  een mock via `as unknown as Mock` (type uit `vitest`), en roep route-middleware aan
  met twee (lege) route-argumenten.

## Toegankelijkheid (axe-core)

Twee lagen: in de componenttests (draait mee in `pnpm test`), en met de hand in
een echte browser voor kleurcontrast.

**In de componenttests** (`tests/toegankelijkheid.test.ts`, hulp in
`tests/helpers/axe.ts`):

- `expect(await axeViolations(wrapper)).toEqual([])`; mount met
  `attachTo: document.body` en ruim op met `document.body.innerHTML = ""`.
- Vangt namen en labels (knoppen met alleen een pictogram, keuzerondjes,
  invoervelden, een contenteditable), rollen, ARIA, de volgorde van koppen en
  alt-teksten. Geen kleurcontrast: jsdom berekent geen opmaak.
- Bij een **nieuwe pagina of component met formulieren, knoppen of koppen**: voeg
  hem toe aan die suite, met realistische data (bv. twee uitvoeringen, zodat er
  keuzerondjes zijn) en een controle dat de inhoud er echt staat.
- axe ziet de Vuetify-stubs (`tests/helpers/ui.ts`). Komt een melding van een
  stub, maak de stub dan net zo toegankelijk als het echte Vuetify-component;
  zet geen regel uit om groen te worden.
- Een geneste interactieve kaart (`role="link"` om links en knoppen heen) mag
  niet: laat de kaart klikbaar voor de muis en geef de knop een duidelijke naam
  (`aria-label="Kaarten bestellen voor <titel>"`).

**Kleurcontrast, in een echte browser** (nog niet in CI): start de app per thema
(semprecrescendo, jatheater, plusleo), laad `axe.min.js` met Playwright
(`page.addScriptTag`) en draai `axe.run()` op de start-, bestel- en loginpagina en
de beheerpagina's. Doe dit na wijzigingen aan kleuren of thema's. Norm: 4,5:1 voor
gewone tekst, 3:1 voor grote of vette tekst. Bekend en onschuldig:
`aria-tooltip-name` op gesloten Vuetify-tooltips (de knoppen hebben zelf een naam).

## Dekking

De frontend meet dekking met V8 (`pnpm test:coverage`, rapport in
`packages/client/coverage/index.html`). Test nieuwe functionaliteit inhoudelijk,
inclusief foutpaden; de drempels staan in `packages/client/vitest.config.ts`.
