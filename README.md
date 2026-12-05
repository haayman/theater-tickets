# theater-tickets

Kaartverkoop voor theatergroepen. Eén codebase bedient meerdere organisaties, elk
met een eigen database, huisstijl en instellingen.

- voorstellingen en uitvoeringen beheren
- online reserveren en betalen via Mollie
- tickets met QR-code per mail, met agenda-uitnodiging
- kassa-scherm om tickets bij de ingang te controleren
- annuleren en terugbetalen, wachtlijst en kaarten te koop aanbieden
- gebruikers met de rollen beheerder, kassa en speler

## Opbouw

| Map | Inhoud |
|---|---|
| `packages/api` | API: NestJS, MikroORM (MySQL), BullMQ (Redis) voor mail en betalingen |
| `packages/client` | website en beheer: Nuxt-layer met Vuetify |
| `apps/<organisatie>` | app per organisatie: naam, logo en kleuren (`theme.json`), mailopmaak en instellingen |
| `deploy` | Docker Compose, update- en backupscripts voor de server |

Alle organisaties zitten in één Docker-image, `ghcr.io/haayman/theater-tickets`.
Bij elke merge naar `master` test GitHub Actions de code, bouwt de image en
publiceert hem. Servers halen een nieuwe versie zelf op met `update.sh`.

## Installatie op een server

Per organisatie draaien vijf containers: API, client (website), MySQL, Redis en een
backup-container. MySQL en Redis zijn alleen intern bereikbaar; de client luistert op
`127.0.0.1` voor een reverse proxy op dezelfde machine.

In de voorbeelden heet de organisatie `semprecrescendo`: de mapnaam onder `apps/`.

### Vereisten

- Linux met Docker en de compose-plugin
- een gebruiker in de groep `docker` (dat staat gelijk aan root-rechten)
- een reverse proxy met HTTPS, bijvoorbeeld nginx
- een Mollie-account en een mailserver (SMTP)

### 1. Map aanmaken

```sh
mkdir -p /srv/tickets/semprecrescendo
chmod 700 /srv/tickets/semprecrescendo
cd /srv/tickets/semprecrescendo
mkdir config initdb
```

### 2. `update.sh` ophalen

Het script zit in de image. Haal het er eenmalig uit; daarna houdt het zichzelf bij.

```sh
docker run --rm --entrypoint cat ghcr.io/haayman/theater-tickets:latest /app/deploy/update.sh > update.sh
chmod +x update.sh
```

### 3. `.env` aanmaken

Instellingen voor Docker Compose:

```sh
APP=semprecrescendo
CLIENT_PORT=4002                          # per organisatie op deze server een andere poort
DB_PASSWORD=…                             # openssl rand -base64 32
DB_ROOT_PASSWORD=…                        # openssl rand -base64 32
BACKUP_DIR=/mnt/backup/semprecrescendo    # map voor de dagelijkse dumps
BACKUP_UID=1000                           # eigenaar van de dumps (id -u)
BACKUP_GID=1000                           # (id -g)
# BACKUP_TIME=03:00
# BACKUP_KEEP_DAYS=14
```

Maak de backupmap aan: `mkdir -p /mnt/backup/semprecrescendo`.

### 4. `app.env` aanmaken

Instellingen voor de API: Mollie-sleutel, JWT-sleutel, mailserver, adressen. Neem
de variabelen over uit `apps/<organisatie>/.env.example`, behalve `DB_*`, `REDIS_*`
en `API_PORT`; die stelt compose zelf in.

Instellingen die niet als variabele kunnen, zet je in `config/production.js` of
`config/local.js` (`chmod 644`). Zie [deploy/README.md](deploy/README.md#instellingen).

### 5. Database klaarzetten

MySQL laadt de bestanden in `initdb/` bij de eerste start. Maak het bestand op een
machine met een checkout van deze repository en kopieer het naar `initdb/`.

Nieuwe organisatie, lege database:

```sh
deploy/schema-init.sh > 01-schema.sql
```

Bestaande database overzetten:

```sh
deploy/export-database.sh <database> 01-semprecrescendo.sql.gz -u <gebruiker> -p
```

Maak het bestand op de server leesbaar: `chmod 644 initdb/*`. Een onleesbaar bestand
geeft geen foutmelding maar een lege database.

### 6. Starten

```sh
./update.sh
```

Het script haalt de image op, zet `compose.yaml` en `backup.sh` neer, start de
containers en wacht tot API en client gezond zijn.

Bij een overgezette database: controleer de inhoud en verwijder daarna de export uit
`initdb/`.

```sh
docker compose exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets -e "SELECT COUNT(*) FROM reserveringen"'
```

### 7. Beheerder aanmaken

```sh
docker compose exec api node /app/node_modules/@theater-tickets/api/dist/cli/create-admin.js \
  anna anna@voorbeeld.nl "Anna de Vries"
```

Het commando toont een link waarmee de beheerder een wachtwoord instelt. Geef die
link alleen aan die persoon.

### 8. Reverse proxy

Stuur het domein door naar `http://127.0.0.1:<CLIENT_PORT>`. De client geeft `/api`
door aan de API.

Updates, logs, backups en terugzetten: zie [deploy/README.md](deploy/README.md).

## Ontwikkelen

Vereisten: pnpm, Docker en een MySQL-server. pnpm installeert de Node-versie uit
`.nvmrc` zelf.

```sh
pnpm install
cp apps/semprecrescendo/.env.example apps/semprecrescendo/.env   # invullen
pnpm redis:up
pnpm dev:semprecrescendo
```

Een lege database maak je met `deploy/schema-init.sh`.

## Testen

```sh
cd packages/api && pnpm test                       # API, met tijdelijke MySQL en Redis in Docker
cd packages/api && pnpm test:coverage              # API, met dekking
cd packages/client && pnpm test                    # frontend
cd packages/client && pnpm lint && pnpm typecheck
```

## Een organisatie toevoegen

1. Kopieer een bestaande map onder `apps/` naar `apps/<nieuwe-naam>`.
2. Pas de namen aan in `api/package.json` en `client/package.json`, en zet naam,
   logo en kleuren in `theme.json` en `client/public/`.
3. Voeg in de `package.json` in de hoofdmap de scripts `dev:<naam>` en
   `build:<naam>` toe.
4. Na de merge naar `master` zit de organisatie in de image en kun je hem installeren
   zoals hierboven.
