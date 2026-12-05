# Deployment

Elke organisatie draait als een eigen set containers: API, client, MySQL, Redis en
een backup-container. Ze gebruiken allemaal dezelfde image met alle organisaties
erin (`ghcr.io/haayman/theater-tickets`); `APP` in `.env` kiest welke er start.

Hoe een nieuwe versie op een server komt:

1. Je merget naar `master`. GitHub Actions test alles, bouwt de image en zet hem
   op ghcr.io als `:latest` en als `:<commit>`.
2. Op de server draai je, wanneer het jou uitkomt, in de map van de organisatie
   `./update.sh`. Dat haalt de nieuwe image op en start hem. Start hij niet goed,
   dan gaat het vanzelf terug naar de vorige versie.

Er gaat dus niets vanzelf naar een server; elke server kan op een andere machine
staan.

## Wat er per organisatie op de server staat

Eén map per organisatie, bv. `/srv/tickets/semprecrescendo/`:

| Bestand | Wie maakt het | Wat |
|---|---|---|
| `.env` | jij | voor Docker Compose: welke app, poort, databasewachtwoorden (geheim) |
| `app.env` | jij | voor de API: Mollie, mail, JWT-sleutel, adressen (geheim) |
| `config/` | jij, optioneel | `production.js` en/of `local.js` voor de API |
| `initdb/` | jij, eenmalig | de database waarmee MySQL de eerste keer start |
| `update.sh` | eerst jij, daarna zichzelf | ophalen en starten van een versie |
| `compose.yaml`, `backup.sh` | `update.sh` | niet zelf wijzigen: elke update overschrijft ze |
| `deploys.log` | `update.sh` | welke versie wanneer is gestart |

De database en Redis zitten in een intern Docker-netwerk: niet van buiten bereikbaar
en zonder internet. Alleen de client luistert, op `127.0.0.1:<CLIENT_PORT>`, voor de
reverse proxy op dezelfde machine.

## Een organisatie installeren

Eenmalig per server: Docker met de compose-plugin, en een gebruiker in de groep
`docker` die de containers beheert. Lid zijn van `docker` staat gelijk aan root op
die machine, dus geef dat alleen aan wie dat mag.

Daarna per organisatie de stappen hieronder. Het voorbeeld is `semprecrescendo`;
vervang dat overal door de naam van de organisatie (de mapnaam onder `apps/`).

### 1. Map maken

```sh
mkdir -p /srv/tickets/semprecrescendo
chmod 700 /srv/tickets/semprecrescendo      # er komen wachtwoorden in
cd /srv/tickets/semprecrescendo
mkdir config initdb
```

### 2. `update.sh` uit de image halen

`update.sh` zit in de image. Deze ene keer haal je het er met de hand uit; daarna
werkt het zichzelf bij bij elke update.

```sh
docker run --rm --entrypoint cat ghcr.io/haayman/theater-tickets:latest /app/deploy/update.sh > update.sh
chmod +x update.sh
```

(Dit start een container die alleen het bestand afdrukt; de uitvoer gaat naar
`update.sh`.)

### 3. `.env` maken

```sh
APP=semprecrescendo
CLIENT_PORT=4002            # per organisatie op deze server een andere poort
DB_PASSWORD=…               # maak met: openssl rand -base64 32
DB_ROOT_PASSWORD=…          # nog een keer, een ander wachtwoord
BACKUP_DIR=/mnt/backup/semprecrescendo   # map of mountpoint voor de dagelijkse dumps
BACKUP_UID=1000             # eigenaar van de dumps: id -u van wie ze kopieert
BACKUP_GID=1000             # en id -g
# BACKUP_TIME=03:00
# BACKUP_KEEP_DAYS=14
```

`IMAGE_TAG` zet `update.sh` er zelf in. Maak de map voor de backups alvast aan
(`mkdir -p /mnt/backup/semprecrescendo`); anders maakt Docker hem aan als root.

### 4. `app.env` maken

Alles uit `apps/<app>/.env.example` in de repository, **behalve** `DB_*`, `REDIS_*`
en `API_PORT`: die zet compose zelf. De namen staan in
`packages/api/config/custom-environment-variables.js`.

### 5. Eventueel `config/`

Voor instellingen die niet (handig) als variabele kunnen, bv. de mail: zet
`production.js` en/of `local.js` in `config/`, zoals nu in `apps/<app>/api/config/`.
Als hetzelfde op meer plekken staat, wint de laatste van: standaardwaarden <
`production.js` < `local.js` < `app.env`.

De container moet ze kunnen lezen: `chmod 644 config/*.js`. Zet geheimen daarom
liever in `app.env`.

### 6. De database klaarzetten

MySQL leest `initdb/` alleen bij de allereerste start, als de database nog leeg is.
Zet er dus vóór stap 7 een bestand in. Beide scripts hieronder staan in de
repository (niet op de server): draai ze op een machine met een checkout en kopieer
het resultaat naar `initdb/` op de server.

**Overstappen: de huidige database meenemen.** Op de machine waar de huidige
database draait:

```sh
deploy/export-database.sh <database> 01-semprecrescendo.sql.gz -u <gebruiker> -p
```

Dat geeft tabellen, gegevens, triggers en de procedure in één bestand.

**Nieuwe organisatie: lege database.**

```sh
deploy/schema-init.sh > 01-schema.sql
```

Kopieer het bestand naar `initdb/` op de server en maak het leesbaar voor MySQL in
de container:

```sh
chmod 644 initdb/*
```

Let op: een bestand dat MySQL niet kan lezen geeft **geen** foutmelding, maar een
lege database. Controleer daarom na stap 7.

### 7. Starten

```sh
./update.sh
```

Dat haalt de nieuwste image op, zet `compose.yaml` en `backup.sh` neer, start alles
en wacht tot de API en de client gezond zijn. Mist er iets in `.env`, dan zegt het
script wat.

Bij een export: kijk of de gegevens er echt in staan.

```sh
docker compose exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets -e "SELECT COUNT(*) FROM reserveringen"'
```

Klopt het, haal de export dan weg uit `initdb/`: er staan persoonsgegevens in, en
MySQL gebruikt hem niet meer.

### 8. Eerste beheerder

Een nieuwe organisatie heeft nog geen gebruikers, dus niemand kan inloggen. Maak een
beheerder aan:

```sh
docker compose exec api node /app/node_modules/@theater-tickets/api/dist/cli/create-admin.js \
  anna anna@voorbeeld.nl "Anna de Vries"
```

Het commando drukt een link af waarmee die persoon zelf een wachtwoord instelt (er
wordt niets gemaild). Geef de link alleen aan die persoon. Hetzelfde commando werkt
ook later, als niemand meer kan inloggen.

### 9. Reverse proxy

Laat nginx (of wat er al draait) doorsturen naar `http://127.0.0.1:<CLIENT_PORT>`.
De client stuurt `/api` zelf door naar de API.

## Dagelijks gebruik

Alles in de map van de organisatie, bv. `cd /srv/tickets/semprecrescendo`.

| Wat | Hoe |
|---|---|
| Nieuwste versie | `./update.sh` |
| Welke versie draait er | `./update.sh status` |
| Terug naar een vorige versie | `./update.sh <commit>` (zie `deploys.log`) |
| Logs | `docker compose logs -f api` (of `client`, `mysql`, `backup`) |
| Nu een backup | `docker compose exec backup bash /backup.sh now` |
| Herstarten | `docker compose restart api client` |

## Backups

Elke dag om `BACKUP_TIME` komt er een `tickets-<datum-tijd>.sql.gz` in `BACKUP_DIR`;
bestanden ouder dan `BACKUP_KEEP_DAYS` dagen worden opgeruimd. Ze zijn alleen
leesbaar voor `BACKUP_UID`. Kopieer ze ook naar een andere plek: een backup op
dezelfde schijf helpt niet als die schijf stukgaat.

**Terugzetten** (overschrijft de huidige database):

```sh
docker compose stop api
gunzip -c /mnt/backup/semprecrescendo/tickets-….sql.gz \
  | docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets'
docker compose start api
```

Een backup kan ook in `initdb/` om een organisatie op een nieuwe server te starten.

## Goed om te weten

- De image staat openbaar op ghcr.io, zodat servers hem zonder inloggen kunnen
  ophalen. Er zitten geen geheimen in.
- De Node-versie staat op drie plekken: `.nvmrc`, `devEngines.runtime` in
  `package.json` en `NODE_VERSION` in het `Dockerfile`. Pas ze samen aan.
- Databasewijzigingen (nieuwe kolommen, triggers) gaan nog met de hand: er zijn geen
  migraties.
- Lokaal de image bouwen: `docker build -t ghcr.io/haayman/theater-tickets:test .`
