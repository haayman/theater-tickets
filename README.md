# theater-tickets

Kaartverkoop voor theatergroepen: voorstellingen en uitvoeringen beheren,
reserveren en online betalen (Mollie), tickets met QR-code per mail, en een
kassa-scherm voor bij de ingang. Eén codebase voor meerdere organisaties, elk met
een eigen database, huisstijl en instellingen.

## Opbouw

pnpm-monorepo:

| Map | Wat |
|---|---|
| `packages/api` | de API: NestJS, MikroORM (MySQL), BullMQ (Redis) voor mail en betalingen |
| `packages/client` | de website en het beheer: een Nuxt-layer met Vuetify |
| `apps/<organisatie>/` | per organisatie een kleine app die beide gebruikt, met eigen `theme.json` (kleuren voor site en mail), `.env` en `api/config/` |
| `deploy/` | Docker Compose en scripts voor de servers |

Organisaties nu: `jatheater`, `plusleo` en `semprecrescendo`.

## Ontwikkelen

Nodig: pnpm, Docker en een MySQL-database. De Node-versie staat in `.nvmrc`; pnpm
haalt hem zelf op.

```sh
pnpm install
cp apps/semprecrescendo/.env.example apps/semprecrescendo/.env   # en invullen
pnpm redis:up                  # Redis voor de queues, in Docker
pnpm dev:semprecrescendo       # API en client met herladen bij wijzigingen
```

Een lege database maak je met `deploy/schema-init.sh` (schema, procedure en
triggers in één bestand). Geheimen (wachtwoorden, JWT-sleutel, Mollie) staan in de
`.env` van de app en nooit in git.

## Testen

```sh
cd packages/api && pnpm test              # API, met een wegwerp-MySQL en -Redis in Docker
cd packages/api && pnpm test:coverage     # idem, met dekking
cd packages/client && pnpm test           # frontend
cd packages/client && pnpm lint && pnpm typecheck
```

Meer over hoe de tests in elkaar zitten: `.claude/skills/tests-schrijven/SKILL.md`.

## Deployment

Bij elke PR draaien de tests en een proefbuild van de image. Na een merge naar
`master` bouwt GitHub Actions één Docker-image met alle organisaties en zet die op
`ghcr.io/haayman/theater-tickets`. Er gaat niets vanzelf naar een server: op elke
server haal je met `./update.sh` de nieuwe versie op wanneer het jou uitkomt. Per
organisatie draaien daar de API, de client, een eigen MySQL en Redis, en een
dagelijkse backup.

Installeren en beheren: zie [deploy/README.md](deploy/README.md).
